"""Integração com a API real (opcional). Ex.:
FRONTEIRA_API_URL=http://localhost:3000 FRONTEIRA_VISION_KEY=e2e-chave-visao pytest tests/test_integration_api.py
"""
import os
from datetime import datetime, timedelta, timezone

import pytest

from fronteira_vision.analytics import WindowAnalyzer
from fronteira_vision.client import IngestClient
from fronteira_vision.config import AnalysisConfig
from fronteira_vision.detection import Detection

API = os.environ.get("FRONTEIRA_API_URL")
KEY = os.environ.get("FRONTEIRA_VISION_KEY")
pytestmark = pytest.mark.skipif(not (API and KEY), reason="defina FRONTEIRA_API_URL e FRONTEIRA_VISION_KEY")


class Fake:
    name = "motion"
    confidence_cap = 0.6

    def detect(self, frame):
        return []


def test_round_trip_simulated_observation():
    client = IngestClient(API, KEY)
    cams = client.list_cameras()
    assert cams, "nenhuma câmera autorizada e habilitada para esta chave"
    cam = cams[0]
    an = WindowAnalyzer(AnalysisConfig.from_api(cam.analysis_config), Fake(), quality="simulated")
    for i in range(20):
        an.process_detections(i * 0.5, [Detection(0.5, 0.1 + 0.05 * i, 0.06, 0.06, "car", 0.9)])
        an.frames += 1
    end = datetime.now(timezone.utc)
    obs = an.flush(cam.id, end - timedelta(seconds=10), end, 20)
    res = client.post_observation(obs)
    assert res["ok"] is True
