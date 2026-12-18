"""Geometria em coordenadas de imagem normalizadas (0..1)."""
from __future__ import annotations

import math
from typing import Sequence

Point = tuple[float, float]


def cross(o: Point, a: Point, b: Point) -> float:
    return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])


def side_of_line(line: Sequence[Point], p: Point) -> float:
    """>0 de um lado, <0 do outro (sinal do produto vetorial)."""
    return cross(line[0], line[1], p)


def segments_intersect(p1: Point, p2: Point, q1: Point, q2: Point) -> bool:
    d1 = cross(q1, q2, p1)
    d2 = cross(q1, q2, p2)
    d3 = cross(p1, p2, q1)
    d4 = cross(p1, p2, q2)
    return ((d1 > 0) != (d2 > 0)) and ((d3 > 0) != (d4 > 0)) and d1 != 0 and d2 != 0


def polyline_length(pts: Sequence[Point]) -> float:
    return sum(math.dist(pts[i], pts[i + 1]) for i in range(len(pts) - 1))


def project_on_polyline(pts: Sequence[Point], p: Point) -> tuple[float, float]:
    """Retorna (distância ao longo da linha, distância perpendicular) em unidades normalizadas."""
    best = (0.0, math.inf)
    acc = 0.0
    for i in range(len(pts) - 1):
        a, b = pts[i], pts[i + 1]
        dx, dy = b[0] - a[0], b[1] - a[1]
        seg = math.hypot(dx, dy)
        if seg == 0:
            continue
        t = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (seg * seg)))
        proj = (a[0] + t * dx, a[1] + t * dy)
        d = math.dist(proj, p)
        if d < best[1]:
            best = (acc + t * seg, d)
        acc += seg
    return best


def point_in_polygon(poly: Sequence[Point], p: Point) -> bool:
    inside = False
    n = len(poly)
    for i in range(n):
        a, b = poly[i], poly[(i + 1) % n]
        if (a[1] > p[1]) != (b[1] > p[1]):
            x = a[0] + (p[1] - a[1]) * (b[0] - a[0]) / (b[1] - a[1])
            if p[0] < x:
                inside = not inside
    return inside


def crossing_sign(line: Sequence[Point], p0: Point, p1: Point) -> int:
    """+1 se o trajeto p0→p1 cruza a linha do lado negativo para o positivo, -1 no sentido oposto, 0 se não cruza.

    Intervalo semiaberto: tocar a linha conta uma única vez (ao sair do lado de origem).
    """
    a, b = line[0], line[1]
    s0, s1 = cross(a, b, p0), cross(a, b, p1)
    if s0 < 0 <= s1:
        sign = 1
    elif s0 > 0 >= s1:
        sign = -1
    else:
        return 0
    d3, d4 = cross(p0, p1, a), cross(p0, p1, b)
    if d3 == 0 or d4 == 0 or (d3 > 0) != (d4 > 0):
        return sign
    return 0
