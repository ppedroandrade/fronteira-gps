"""Agregação por janela: contagem por sentido, veículos parados, fila e câmera congelada."""
from __future__ import annotations

import statistics
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Literal

import numpy as np
import cv2

from .config import AnalysisConfig
from .detection import VEHICLE_CLASSES, Detection, Detector
from .geometry import crossing_sign, point_in_polygon, polyline_length, project_on_polyline
from .tracker import Track, Tracker


class FrozenDetector:
    """Detecta imagem congelada comparando miniaturas de quadros consecutivos.

    O relógio "AO VIVO" dos players é do navegador, não da câmera; por isso a checagem é pelo conteúdo.
    """

    def __init__(self, threshold: float = 0.6, seconds: float = 20.0) -> None:
        self.threshold = threshold
        self.seconds = seconds
        self._prev: np.ndarray | None = None
        self._still_since: float | None = None

    def update(self, t: float, frame: np.ndarray) -> bool:
        small = cv2.resize(cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY), (32, 32), interpolation=cv2.INTER_AREA).astype(np.float32)
        frozen = False
        if self._prev is not None:
            diff = float(np.mean(np.abs(small - self._prev)))
            if diff < self.threshold:
                self._still_since = t if self._still_since is None else self._still_since
                frozen = t - self._still_since >= self.seconds
            else:
                self._still_since = None
        self._prev = small
        return frozen


@dataclass
class QueueSample:
    length_frac: float  # fração da faixa ocupada pela fila contínua a partir da cabeça
    occupancy: float  # fração dos trechos da faixa com veículo


def estimate_queue(cfg: AnalysisConfig, tracks: list[Track], stopped_ids: set[int],
                   bins: int = 20, max_gap_frac: float = 0.12) -> QueueSample | None:
    """Fila = veículos parados/lentos contínuos a partir da cabeça da faixa (início da polilinha)."""
    lane = cfg.queue_lane
    if not lane:
        return None
    total = polyline_length(lane)
    if total <= 0:
        return None
    occupied = [False] * bins
    queued: list[tuple[float, float]] = []  # (início, fim) ao longo da faixa, em fração
    for tr in tracks:
        s, d = project_on_polyline(lane, (tr.det.cx, tr.det.cy))
        if d > cfg.lane_width:
            continue
        half = max(tr.det.w, tr.det.h) / 2 / total
        frac = s / total
        lo, hi = max(0.0, frac - half), min(1.0, frac + half)
        for b in range(int(lo * bins), min(bins, int(hi * bins) + 1)):
            occupied[b] = True
        if tr.id in stopped_ids:
            queued.append((lo, hi))
    queued.sort()
    end = 0.0
    for lo, hi in queued:
        if lo - end > max_gap_frac:
            break
        end = max(end, hi)
    return QueueSample(length_frac=end, occupancy=sum(occupied) / bins)


@dataclass
class WindowAnalyzer:
    cfg: AnalysisConfig
    detector: Detector
    stop_seconds: float = 4.0
    stop_eps: float = 0.012
    quality: Literal["estimated", "simulated"] = "estimated"
    tracker: Tracker = field(default_factory=Tracker)
    frozen: FrozenDetector = field(default_factory=FrozenDetector)

    def __post_init__(self) -> None:
        self._reset()

    def _reset(self) -> None:
        self.frames = 0
        self.frozen_frames = 0
        self.counts = {self.cfg.in_direction: 0, self.cfg.out_direction: 0}
        self.by_class = {c: 0 for c in VEHICLE_CLASSES}
        self.stopped_samples: list[int] = []
        self.queue_samples: list[QueueSample] = []

    # ---- por quadro -------------------------------------------------------------
    def process(self, t: float, frame: np.ndarray) -> None:
        """Analisa um quadro. O quadro não é guardado: só números saem daqui."""
        self.frames += 1
        if self.frozen.update(t, frame):
            self.frozen_frames += 1
            return
        self.process_detections(t, self.detector.detect(frame))

    def process_detections(self, t: float, dets: list[Detection]) -> None:
        if self.cfg.roi:
            dets = [d for d in dets if point_in_polygon(self.cfg.roi, (d.cx, d.cy))]
        live = self.tracker.update(t, dets)
        line = self.cfg.counting_line
        for tr in live:
            if tr.counted or len(tr.history) < 2:
                continue
            (_, x0, y0), (_, x1, y1) = tr.history[-2], tr.history[-1]
            sign = crossing_sign(line, (x0, y0), (x1, y1))
            if sign:
                # Do lado negativo para o positivo (esquerda → direita do vetor da linha) = in_direction.
                direction = self.cfg.in_direction if sign > 0 else self.cfg.out_direction
                self.counts[direction] += 1
                self.by_class[tr.cls] += 1
                tr.counted = True
        stopped = set()
        for tr in live:
            disp = tr.displacement_since(t - self.stop_seconds)
            if disp is not None and disp < self.stop_eps:
                stopped.add(tr.id)
        self.stopped_samples.append(len(stopped))
        q = estimate_queue(self.cfg, live, stopped)
        if q is not None:
            self.queue_samples.append(q)

    # ---- por janela -------------------------------------------------------------
    def flush(self, camera_id: str, window_start: datetime, window_end: datetime,
              expected_frames: int | None = None) -> dict[str, Any]:
        frozen = self.frames > 0 and self.frozen_frames / self.frames > 0.5
        analyzed = self.frames - self.frozen_frames
        coverage = 1.0 if not expected_frames else min(1.0, analyzed / max(1, expected_frames))
        confidence = 0.0 if frozen or analyzed == 0 else round(self.detector.confidence_cap * coverage, 3)
        queue_m = None
        occupancy = None
        if self.queue_samples and self.cfg.queue_lane_length_m:
            queue_m = round(statistics.median(s.length_frac for s in self.queue_samples) * self.cfg.queue_lane_length_m, 1)
            occupancy = round(statistics.fmean(s.occupancy for s in self.queue_samples), 3)
        obs = {
            "cameraId": camera_id,
            "windowStart": _iso(window_start),
            "windowEnd": _iso(window_end),
            "framesAnalyzed": analyzed,
            "vehiclesCounted": {"to_brazil": self.counts["to_brazil"], "to_paraguay": self.counts["to_paraguay"]},
            "vehiclesByClass": dict(self.by_class),
            "stoppedVehicles": int(round(statistics.median(self.stopped_samples))) if self.stopped_samples else 0,
            "queueLengthM": None if frozen else queue_m,
            "queueOccupancy": None if frozen else occupancy,
            "confidence": confidence,
            "detector": self.detector.name,
            "frozen": frozen,
            "quality": self.quality,
        }
        self._reset()
        return obs


def _iso(d: datetime) -> str:
    if d.tzinfo is None:
        d = d.replace(tzinfo=timezone.utc)
    return d.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
