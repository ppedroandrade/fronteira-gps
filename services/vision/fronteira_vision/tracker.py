"""Rastreador simples por IoU + distância do centro (sem identificação de pessoas ou placas)."""
from __future__ import annotations

import math
from dataclasses import dataclass, field

from .detection import Detection, VehicleClass


def iou(a: tuple[float, float, float, float], b: tuple[float, float, float, float]) -> float:
    ix = max(0.0, min(a[2], b[2]) - max(a[0], b[0]))
    iy = max(0.0, min(a[3], b[3]) - max(a[1], b[1]))
    inter = ix * iy
    union = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter
    return inter / union if union > 0 else 0.0


@dataclass
class Track:
    id: int
    det: Detection
    history: list[tuple[float, float, float]] = field(default_factory=list)  # (t, cx, cy)
    missed: int = 0
    counted: bool = False
    cls_votes: dict[str, int] = field(default_factory=dict)

    @property
    def cls(self) -> VehicleClass:
        return max(self.cls_votes, key=self.cls_votes.__getitem__) if self.cls_votes else self.det.cls  # type: ignore[return-value]

    def displacement_since(self, t: float) -> float | None:
        pts = [p for p in self.history if p[0] >= t]
        if len(pts) < 2 or self.history[0][0] > t:
            return None
        return math.dist(pts[0][1:], pts[-1][1:])


class Tracker:
    def __init__(self, max_missed: int = 4, min_iou: float = 0.1, max_jump: float = 0.15) -> None:
        self.tracks: list[Track] = []
        self.max_missed = max_missed
        self.min_iou = min_iou
        self.max_jump = max_jump
        self._next = 1

    def update(self, t: float, dets: list[Detection]) -> list[Track]:
        pairs: list[tuple[float, int, int]] = []
        for ti, tr in enumerate(self.tracks):
            for di, d in enumerate(dets):
                ov = iou(tr.det.box, d.box)
                dist = math.dist((tr.det.cx, tr.det.cy), (d.cx, d.cy))
                if ov >= self.min_iou or dist <= self.max_jump:
                    pairs.append((ov - dist, ti, di))
        pairs.sort(reverse=True)
        used_t: set[int] = set()
        used_d: set[int] = set()
        for _, ti, di in pairs:
            if ti in used_t or di in used_d:
                continue
            used_t.add(ti)
            used_d.add(di)
            tr = self.tracks[ti]
            tr.det = dets[di]
            tr.missed = 0
            tr.history.append((t, dets[di].cx, dets[di].cy))
            tr.cls_votes[dets[di].cls] = tr.cls_votes.get(dets[di].cls, 0) + 1
        for ti, tr in enumerate(self.tracks):
            if ti not in used_t:
                tr.missed += 1
        self.tracks = [tr for tr in self.tracks if tr.missed <= self.max_missed]
        for di, d in enumerate(dets):
            if di not in used_d:
                self.tracks.append(Track(self._next, d, [(t, d.cx, d.cy)], cls_votes={d.cls: 1}))
                self._next += 1
        for tr in self.tracks:  # histórico curto: só o necessário para fluxo e parada
            if len(tr.history) > 120:
                del tr.history[:-120]
        return [tr for tr in self.tracks if tr.missed == 0]
