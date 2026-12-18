"""Ponta a ponta com vídeo SIMULADO: leitura, detector por movimento, rastreio e agregação."""
import os
from pathlib import Path

import pytest

from fronteira_vision.cli import analyze_file
from fronteira_vision.config import AnalysisConfig

from .synth import CONFIG, EXPECTED, make_video


def test_motion_pipeline_counts_and_queue(tmp_path: Path):
    video = make_video(tmp_path / "sim.avi")
    windows = analyze_file(str(video), AnalysisConfig.from_api(CONFIG), "motion", window_s=60, fps=5,
                           quality="simulated")
    assert len(windows) == 1
    w = windows[0]
    assert w["vehiclesCounted"] == EXPECTED
    assert w["quality"] == "simulated" and w["detector"] == "motion"
    assert w["stoppedVehicles"] >= 3
    assert 45 <= w["queueLengthM"] <= 95, w
    assert 0 < w["confidence"] <= 0.6
    assert not w["frozen"]


def test_frozen_stream_is_flagged(tmp_path: Path):
    video = make_video(tmp_path / "frozen.avi", seconds=60, frozen_after=4)
    w = analyze_file(str(video), AnalysisConfig.from_api(CONFIG), "motion", window_s=60, fps=5)[0]
    assert w["frozen"] and w["confidence"] == 0 and w["queueLengthM"] is None


@pytest.mark.skipif(not os.environ.get("FRONTEIRA_VISION_CLIP"), reason="defina FRONTEIRA_VISION_CLIP e FRONTEIRA_VISION_CLIP_CONFIG")
def test_real_clip_smoke():
    """Clipe real fornecido pelo operador (com permissão). Só verifica que o pipeline roda e gera números."""
    import json
    cfg = AnalysisConfig.from_api(json.loads(Path(os.environ["FRONTEIRA_VISION_CLIP_CONFIG"]).read_text()))
    windows = analyze_file(os.environ["FRONTEIRA_VISION_CLIP"], cfg, os.environ.get("VISION_DETECTOR", "motion"),
                           os.environ.get("YOLO_WEIGHTS"), window_s=30, fps=5)
    assert windows and all(w["framesAnalyzed"] > 0 for w in windows)
    print(json.dumps(windows, ensure_ascii=False, indent=1))
