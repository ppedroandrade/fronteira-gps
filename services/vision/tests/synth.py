"""Vídeo SIMULADO de trânsito para testes (retângulos sobre fundo). Não representa câmera real."""
from __future__ import annotations

from pathlib import Path

import cv2
import numpy as np

W, H, FPS = 640, 360, 10
CAR_W, CAR_H = 40, 24
SPEED = 0.25  # fração da altura por segundo

# (instante de entrada, x normalizado, sentido) — "down" cruza a linha de cima para baixo
MOVING = [(1.0, 0.20, "down"), (5.0, 0.20, "down"), (9.0, 0.30, "down"), (3.0, 0.50, "up"), (8.0, 0.55, "up")]
# Veículos que descem pela faixa de fila (x=0.85) e param em fila a partir da cabeça (y=0.92)
QUEUE_STOPS = [(0.5, 0.92), (1.5, 0.80), (2.5, 0.68)]
QUEUE_X = 0.85

CONFIG = {
    "countingLine": [[0.0, 0.5], [0.7, 0.5]],
    "inDirection": "to_brazil",
    "queueLane": [[QUEUE_X, 0.97], [QUEUE_X, 0.05]],
    "queueLaneLengthM": 200,
}
EXPECTED = {"to_brazil": 3, "to_paraguay": 2}


def car_positions(t: float) -> list[tuple[float, float]]:
    pos = []
    for start, x, d in MOVING:
        dt = t - start
        if dt < 0:
            continue
        y = -0.1 + SPEED * dt if d == "down" else 1.1 - SPEED * dt
        if -0.1 <= y <= 1.1:
            pos.append((x, y))
    for start, stop_y in QUEUE_STOPS:
        dt = t - start
        if dt < 0:
            continue
        pos.append((QUEUE_X, min(stop_y, -0.05 + SPEED * 1.6 * dt)))
    return pos


def make_video(path: Path, seconds: float = 20.0, frozen_after: float | None = None) -> Path:
    rng = np.random.default_rng(42)
    base = np.full((H, W, 3), 110, np.uint8)
    cv2.rectangle(base, (0, 0), (W, H), (90, 95, 100), -1)
    cv2.line(base, (int(0.4 * W), 0), (int(0.4 * W), H), (200, 200, 200), 2)
    writer = cv2.VideoWriter(str(path), cv2.VideoWriter_fourcc(*"MJPG"), FPS, (W, H))
    last = None
    for i in range(int(seconds * FPS)):
        t = i / FPS
        if frozen_after is not None and t >= frozen_after and last is not None:
            writer.write(last)
            continue
        frame = base.copy()
        for x, y in car_positions(t):
            cx, cy = int(x * W), int(y * H)
            cv2.rectangle(frame, (cx - CAR_W // 2, cy - CAR_H // 2), (cx + CAR_W // 2, cy + CAR_H // 2), (30, 40, 220), -1)
        noise = rng.normal(0, 2, frame.shape).astype(np.int16)
        frame = np.clip(frame.astype(np.int16) + noise, 0, 255).astype(np.uint8)
        writer.write(frame)
        last = frame
    writer.release()
    return path
