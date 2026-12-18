"""Configuração de análise de uma câmera (vem da API: analysisConfig)."""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Literal

from .geometry import Point

Direction = Literal["to_brazil", "to_paraguay"]


@dataclass(frozen=True)
class AnalysisConfig:
    """Coordenadas normalizadas (0..1) sobre o quadro.

    counting_line: veículos que cruzam a linha da esquerda para a direita do vetor
        (do 1º para o 2º ponto) seguem em ``in_direction``; o sentido oposto conta como a outra direção.
    queue_lane: polilinha da faixa de fila, começando na CABEÇA da fila (perto da ponte/aduana).
    queue_lane_length_m: comprimento real da faixa em metros (calibrado em campo).
    roi: polígono opcional; detecções fora dele são ignoradas.
    """

    counting_line: tuple[Point, Point]
    in_direction: Direction
    queue_lane: tuple[Point, ...] | None = None
    queue_lane_length_m: float | None = None
    roi: tuple[Point, ...] | None = None
    lane_width: float = 0.06  # meia-largura da faixa de fila (normalizada)
    extra: dict[str, Any] = field(default_factory=dict)

    @staticmethod
    def from_api(d: dict[str, Any]) -> "AnalysisConfig":
        line = d.get("countingLine")
        if not line or len(line) != 2:
            raise ValueError("analysisConfig.countingLine precisa de 2 pontos")
        direction = d.get("inDirection")
        if direction not in ("to_brazil", "to_paraguay"):
            raise ValueError("analysisConfig.inDirection inválido")

        def pts(v: Any) -> tuple[Point, ...]:
            out = tuple((float(x), float(y)) for x, y in v)
            for x, y in out:
                if not (0 <= x <= 1 and 0 <= y <= 1):
                    raise ValueError("coordenadas devem estar normalizadas entre 0 e 1")
            return out

        lane = pts(d["queueLane"]) if d.get("queueLane") else None
        length = d.get("queueLaneLengthM")
        if lane is not None and (not length or float(length) <= 0):
            raise ValueError("queueLaneLengthM é obrigatório quando há queueLane")
        a, b = pts(line)
        return AnalysisConfig(
            counting_line=(a, b),
            in_direction=direction,
            queue_lane=lane,
            queue_lane_length_m=float(length) if length else None,
            roi=pts(d["roi"]) if d.get("roi") else None,
            lane_width=float(d.get("laneWidth", 0.06)),
        )

    @property
    def out_direction(self) -> Direction:
        return "to_paraguay" if self.in_direction == "to_brazil" else "to_brazil"
