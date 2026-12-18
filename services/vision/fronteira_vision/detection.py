"""Detectores de veículos. Só classes de veículo saem daqui; pessoas nunca."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Literal, Protocol

import cv2
import numpy as np

VehicleClass = Literal["car", "motorcycle", "bus", "truck"]
VEHICLE_CLASSES: tuple[VehicleClass, ...] = ("car", "motorcycle", "bus", "truck")

# Índices COCO usados pelos modelos YOLO. Pessoa (0) fica de fora de propósito.
COCO_VEHICLES: dict[int, VehicleClass] = {2: "car", 3: "motorcycle", 5: "bus", 7: "truck"}


@dataclass(frozen=True)
class Detection:
    """Caixa normalizada (0..1): centro e tamanho."""

    cx: float
    cy: float
    w: float
    h: float
    cls: VehicleClass
    score: float

    @property
    def box(self) -> tuple[float, float, float, float]:
        return (self.cx - self.w / 2, self.cy - self.h / 2, self.cx + self.w / 2, self.cy + self.h / 2)


class Detector(Protocol):
    name: Literal["yolo", "motion"]
    # Confiança máxima que este detector pode dar ao resultado agregado.
    confidence_cap: float

    def detect(self, frame: np.ndarray) -> list[Detection]: ...


class MotionDetector:
    """Detector por diferença de fundo com atualização seletiva. Não usa modelo nem internet.

    O fundo só aprende rápido onde NÃO há veículo; sob um veículo parado ele aprende muito devagar
    (minutos), então a fila continua visível. Funciona em câmera FIXA; não distingue tipo de veículo
    (tudo vira "car") e pode confundir outros objetos em movimento. Por isso a confiança é limitada.
    """

    name: Literal["motion"] = "motion"
    confidence_cap = 0.6

    def __init__(self, min_area: float = 0.002, max_area: float = 0.25, threshold: float = 25.0,
                 fast_rate: float = 0.05, slow_rate: float = 0.0005, warmup_frames: int = 5) -> None:
        self.min_area = min_area
        self.max_area = max_area
        self.threshold = threshold
        self.fast_rate = fast_rate
        self.slow_rate = slow_rate
        self.warmup_frames = warmup_frames
        self._bg: np.ndarray | None = None
        self._frames = 0
        self._kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))

    def detect(self, frame: np.ndarray) -> list[Detection]:
        h, w = frame.shape[:2]
        # Cor completa (não só cinza): um carro vermelho sobre asfalto cinza pode ter o mesmo brilho.
        gray = cv2.GaussianBlur(frame, (5, 5), 0).astype(np.float32)
        self._frames += 1
        if self._bg is None or self._frames <= self.warmup_frames:
            # aquecimento: média dos primeiros quadros (assume-se cena com pouco movimento)
            self._bg = gray if self._bg is None else self._bg + (gray - self._bg) / self._frames
            return []
        diff = cv2.absdiff(gray, self._bg).max(axis=2)
        mask = (diff > self.threshold).astype(np.uint8) * 255
        mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, self._kernel)
        mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, self._kernel, iterations=2)
        rate = np.where(mask > 0, self.slow_rate, self.fast_rate).astype(np.float32)[..., None]
        self._bg += rate * (gray - self._bg)
        contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        out: list[Detection] = []
        for c in contours:
            x, y, bw, bh = cv2.boundingRect(c)
            area = (bw * bh) / (w * h)
            if area < self.min_area or area > self.max_area:
                continue
            out.append(Detection((x + bw / 2) / w, (y + bh / 2) / h, bw / w, bh / h, "car", 0.5))
        return out


class YoloDetector:
    """Detector YOLO (pacote opcional ``ultralytics``) restrito a carro, moto, ônibus e caminhão.

    Os pesos precisam estar em arquivo local (``weights``), baixados e conferidos por quem opera o serviço.
    """

    name: Literal["yolo"] = "yolo"
    confidence_cap = 0.9

    def __init__(self, weights: str, min_score: float = 0.35, imgsz: int = 640) -> None:
        try:
            from ultralytics import YOLO  # type: ignore[import-not-found]
        except ImportError as e:  # pragma: no cover - depende de instalação opcional
            raise RuntimeError("Detector YOLO indisponível: instale o extra 'yolo' (pip install .[yolo])") from e
        self.model = YOLO(weights)
        self.min_score = min_score
        self.imgsz = imgsz

    def detect(self, frame: np.ndarray) -> list[Detection]:  # pragma: no cover - precisa de pesos
        h, w = frame.shape[:2]
        res = self.model.predict(frame, imgsz=self.imgsz, conf=self.min_score,
                                 classes=list(COCO_VEHICLES), verbose=False)[0]
        out: list[Detection] = []
        for box, cls, score in zip(res.boxes.xyxy.tolist(), res.boxes.cls.tolist(), res.boxes.conf.tolist()):
            label = COCO_VEHICLES.get(int(cls))
            if label is None:
                continue
            x1, y1, x2, y2 = box
            out.append(Detection((x1 + x2) / 2 / w, (y1 + y2) / 2 / h, (x2 - x1) / w, (y2 - y1) / h, label, float(score)))
        return out


def make_detector(kind: str, weights: str | None = None) -> Detector:
    if kind == "motion":
        return MotionDetector()
    if kind == "yolo":
        if not weights:
            raise ValueError("Informe o arquivo de pesos do YOLO (--weights ou YOLO_WEIGHTS)")
        return YoloDetector(weights)
    raise ValueError(f"detector desconhecido: {kind}")
