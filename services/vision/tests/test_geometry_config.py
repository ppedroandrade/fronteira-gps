import pytest

from fronteira_vision.config import AnalysisConfig
from fronteira_vision.geometry import point_in_polygon, project_on_polyline, segments_intersect, side_of_line


def test_side_and_intersection():
    line = ((0.0, 0.5), (1.0, 0.5))
    assert side_of_line(line, (0.5, 0.4)) < 0 < side_of_line(line, (0.5, 0.6))
    assert segments_intersect((0.5, 0.4), (0.5, 0.6), *line)
    assert not segments_intersect((0.5, 0.1), (0.5, 0.4), *line)


def test_projection_and_polygon():
    s, d = project_on_polyline(((0, 0), (1, 0), (1, 1)), (1.1, 0.5))
    assert s == pytest.approx(1.5) and d == pytest.approx(0.1)
    assert point_in_polygon(((0, 0), (1, 0), (1, 1), (0, 1)), (0.5, 0.5))
    assert not point_in_polygon(((0, 0), (1, 0), (1, 1), (0, 1)), (1.5, 0.5))


def test_config_validation():
    cfg = AnalysisConfig.from_api({"countingLine": [[0, 0.5], [1, 0.5]], "inDirection": "to_paraguay"})
    assert cfg.out_direction == "to_brazil" and cfg.queue_lane is None
    with pytest.raises(ValueError):
        AnalysisConfig.from_api({"countingLine": [[0, 0.5], [1.5, 0.5]], "inDirection": "to_brazil"})
    with pytest.raises(ValueError):
        AnalysisConfig.from_api({"countingLine": [[0, 0.5], [1, 0.5]], "inDirection": "norte"})
    with pytest.raises(ValueError):  # faixa de fila sem comprimento calibrado
        AnalysisConfig.from_api({"countingLine": [[0, 0.5], [1, 0.5]], "inDirection": "to_brazil",
                                 "queueLane": [[0.8, 0.9], [0.8, 0.1]]})
