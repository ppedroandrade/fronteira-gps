"""Leitura de quadros. Nada é gravado em disco: cada quadro vive só na memória até ser analisado."""
from __future__ import annotations

import time
from collections.abc import Iterator

import cv2
import numpy as np

ALLOWED_SCHEMES = ("rtsp://", "rtsps://", "http://", "https://", "file://")


def open_capture(url: str) -> cv2.VideoCapture:
    if not url.startswith(ALLOWED_SCHEMES):
        raise ValueError("endereço de stream não suportado")
    target = url[len("file://"):] if url.startswith("file://") else url
    cap = cv2.VideoCapture(target)
    if not cap.isOpened():
        raise ConnectionError("não foi possível abrir o stream")
    return cap


def frames(url: str, fps: float = 2.0, is_file: bool | None = None,
           max_seconds: float | None = None) -> Iterator[tuple[float, np.ndarray]]:
    """Gera (t_segundos, quadro) amostrados em ``fps``.

    Para arquivos o tempo vem do próprio vídeo; para streams, do relógio local.
    """
    is_file = url.startswith("file://") if is_file is None else is_file
    cap = open_capture(url)
    step = 1.0 / fps
    next_t = 0.0
    start = time.monotonic()
    try:
        while True:
            ok, frame = cap.read()
            if not ok:
                return
            t = cap.get(cv2.CAP_PROP_POS_MSEC) / 1000.0 if is_file else time.monotonic() - start
            if max_seconds is not None and t > max_seconds:
                return
            if t + 1e-6 < next_t:
                continue
            next_t = t + step
            yield t, frame
    finally:
        cap.release()
