"""Lógica de contagem, parada e fila com detecções sintéticas (sem vídeo)."""
from datetime import datetime, timedelta, timezone

import numpy as np

from fronteira_vision.analytics import FrozenDetector, WindowAnalyzer
from fronteira_vision.config import AnalysisConfig
from fronteira_vision.detection import Detection

CFG = AnalysisConfig.from_api({
    "countingLine": [[0.0, 0.5], [0.7, 0.5]],
    "inDirection": "to_brazil",
    "queueLane": [[0.85, 0.97], [0.85, 0.05]],
    "queueLaneLengthM": 200,
})


class FakeDetector:
    name = "yolo"
    confidence_cap = 0.9

    def detect(self, frame):  # não usado
        return []


def car(x, y, cls="car"):
    return Detection(x, y, 0.06, 0.06, cls, 0.9)


def run(seq):
    an = WindowAnalyzer(CFG, FakeDetector())
    for i, dets in enumerate(seq):
        an.process_detections(i * 0.5, dets)
        an.frames += 1
    t0 = datetime(2026, 12, 18, 12, tzinfo=timezone.utc)
    return an.flush("cam", t0, t0 + timedelta(seconds=len(seq) * 0.5), len(seq))


def test_counts_each_direction_once():
    seq = []
    for i in range(12):
        seq.append([car(0.2, 0.2 + 0.05 * i), car(0.5, 0.8 - 0.05 * i, "truck")])
    obs = run(seq)
    assert obs["vehiclesCounted"] == {"to_brazil": 1, "to_paraguay": 1}
    assert obs["vehiclesByClass"]["car"] == 1 and obs["vehiclesByClass"]["truck"] == 1
    assert obs["detector"] == "yolo" and obs["quality"] == "estimated"


def test_vehicle_outside_line_segment_not_counted():
    obs = run([[car(0.85, 0.2 + 0.05 * i)] for i in range(12)])
    assert obs["vehiclesCounted"] == {"to_brazil": 0, "to_paraguay": 0}


def test_queue_from_head_with_stopped_vehicles():
    parked = [car(0.85, 0.92), car(0.85, 0.82), car(0.85, 0.72)]
    far = car(0.85, 0.20)  # parado, mas longe da fila contínua: não conta
    obs = run([parked + [far] for _ in range(20)])
    assert obs["stoppedVehicles"] == 4
    # fila ~ de 0.97 até ~0.69 da imagem = ~0.30 da faixa → ~60 m
    assert 50 <= obs["queueLengthM"] <= 75
    assert 0 < obs["queueOccupancy"] < 0.5
    assert obs["confidence"] == 0.9


def test_moving_vehicles_in_lane_are_not_queue():
    obs = run([[car(0.85, 0.95 - 0.04 * i)] for i in range(20)])
    assert obs["queueLengthM"] == 0


def test_frozen_detector():
    fd = FrozenDetector(seconds=5)
    frame = np.zeros((60, 80, 3), np.uint8)
    assert not any(fd.update(t, frame) for t in range(5))
    assert fd.update(6, frame)
    assert not fd.update(7, np.full((60, 80, 3), 200, np.uint8))


def test_low_coverage_lowers_confidence():
    an = WindowAnalyzer(CFG, FakeDetector())
    an.process_detections(0, [])
    an.frames = 3
    t0 = datetime(2026, 12, 18, tzinfo=timezone.utc)
    obs = an.flush("cam", t0, t0 + timedelta(seconds=60), expected_frames=120)
    assert obs["confidence"] < 0.1
