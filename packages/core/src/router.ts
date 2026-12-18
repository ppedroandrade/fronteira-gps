import { angleDiffDeg, distanceM, projectOnLine, signedTurnDeg, type LngLat } from "./geo";
import { EdgeGridIndex, turnKey, type GraphEdge, type RoadGraph } from "./graph";
import { MinHeap } from "./heap";
import type { RoutingConstraints } from "./matching";

/**
 * Motor de rotas baseado em arestas (edge-based Dijkstra).
 *
 * O estado da busca é a aresta dirigida, o que permite proibir conversões
 * específicas (aresta de entrada → aresta de saída). Garantias:
 *  - nunca percorre aresta em `constraints.blockedEdges`;
 *  - nunca executa conversão em `constraints.bannedTurns`;
 *  - nunca faz retorno (U-turn) fora de becos sem saída.
 * `validateRoute` verifica essas garantias e é usado em testes e em produção
 * como defesa em profundidade.
 */

export interface SnapCandidate {
  edgeId: number;
  /** Fração ao longo da aresta [0, 1]. */
  t: number;
  distanceM: number;
  point: LngLat;
}

export interface SnapOptions {
  maxDistanceM?: number;
  /** Rumo desejado (ex.: sentido da fila). Filtra arestas desalinhadas. */
  bearing?: number;
  bearingTolerance?: number;
  constraints?: RoutingConstraints;
}

export function snap(index: EdgeGridIndex, p: LngLat, opts: SnapOptions = {}): SnapCandidate[] {
  const graph = index.graphRef;
  const maxD = opts.maxDistanceM ?? 250;
  const found: SnapCandidate[] = [];
  for (const id of index.near(p, maxD)) {
    if (opts.constraints?.blockedEdges.has(id)) continue;
    const e = graph.edges[id]!;
    const proj = projectOnLine(p, e.geometry);
    if (!proj || proj.distanceM > maxD) continue;
    if (opts.bearing !== undefined && angleDiffDeg(proj.bearing, opts.bearing) > (opts.bearingTolerance ?? 45)) {
      continue;
    }
    found.push({
      edgeId: id,
      t: e.lengthM > 0 ? Math.min(1, Math.max(0, proj.alongM / e.lengthM)) : 0,
      distanceM: proj.distanceM,
      point: proj.point,
    });
  }
  if (found.length === 0) return [];
  found.sort((a, b) => a.distanceM - b.distanceM);
  const best = found[0]!.distanceM;
  // Mantém arestas do trecho mais próximo (ambos os sentidos) e empates próximos.
  return found.filter((c) => c.distanceM <= best + 8).slice(0, 6);
}

export interface RouteStep {
  type: "depart" | "turn" | "continue" | "arrive";
  modifier: "straight" | "slight_left" | "left" | "sharp_left" | "slight_right" | "right" | "sharp_right" | null;
  roadName: string | null;
  location: LngLat;
  /** Distância percorrida a partir desta manobra até a próxima. */
  distanceM: number;
}

export interface Route {
  edges: number[];
  coordinates: LngLat[];
  distanceM: number;
  durationS: number;
  steps: RouteStep[];
  start: SnapCandidate;
  end: SnapCandidate;
}

export interface RouteOptions {
  constraints: RoutingConstraints;
  /** Multiplicador de custo por aresta (para alternativas). */
  edgeCostFactor?: Map<number, number>;
  originBearing?: number;
  destinationBearing?: number;
  maxSnapDistanceM?: number;
}

export type RouteError = "origin_not_on_network" | "destination_not_on_network" | "no_route";

export type RouteResult = { ok: true; route: Route } | { ok: false; error: RouteError };

/** Penalidade (s) por tipo de conversão. Mão direita (BR e PY). */
export function turnPenaltyS(from: GraphEdge, to: GraphEdge): number {
  const d = signedTurnDeg(from.endBearing, to.startBearing);
  const a = Math.abs(d);
  if (a < 20) return 0;
  if (a < 45) return 2;
  if (a < 135) return d > 0 ? 6 : 12;
  return 20;
}

export function isUTurn(graph: RoadGraph, from: number, to: number): boolean {
  return graph.edges[from]!.reverseId === to;
}

function canUTurnAt(graph: RoadGraph, from: number): boolean {
  const e = graph.edges[from]!;
  // Beco sem saída: a única saída é voltar pela mesma via.
  return graph.nodes[e.to]!.out.every((o) => o === e.reverseId);
}

export function route(index: EdgeGridIndex, origin: LngLat, destination: LngLat, opts: RouteOptions): RouteResult {
  const graph = index.graphRef;
  const { constraints } = opts;
  const factor = (id: number) => opts.edgeCostFactor?.get(id) ?? 1;
  const maxSnap = opts.maxSnapDistanceM ?? 250;

  const starts = snap(index, origin, {
    maxDistanceM: maxSnap,
    constraints,
    bearing: opts.originBearing,
  });
  if (starts.length === 0) return { ok: false, error: "origin_not_on_network" };
  const ends = snap(index, destination, {
    maxDistanceM: maxSnap,
    constraints,
    bearing: opts.destinationBearing,
    bearingTolerance: 60,
  });
  if (ends.length === 0) return { ok: false, error: "destination_not_on_network" };

  const endByEdge = new Map<number, SnapCandidate>();
  for (const c of ends) endByEdge.set(c.edgeId, c);

  const dist = new Float64Array(graph.edges.length).fill(Infinity);
  const prev = new Int32Array(graph.edges.length).fill(-1);
  const startOf = new Map<number, SnapCandidate>();
  const heap = new MinHeap<number>();

  let bestCost = Infinity;
  let bestEnd: { edge: number; cand: SnapCandidate } | null = null;
  let bestSameEdge: { start: SnapCandidate; end: SnapCandidate } | null = null;

  for (const s of starts) {
    const e = graph.edges[s.edgeId]!;
    // Origem e destino na mesma aresta, destino à frente.
    const sameEnd = endByEdge.get(s.edgeId);
    if (sameEnd && sameEnd.t >= s.t) {
      const c = (sameEnd.t - s.t) * e.timeS * factor(s.edgeId);
      if (c < bestCost) {
        bestCost = c;
        bestSameEdge = { start: s, end: sameEnd };
        bestEnd = null;
      }
    }
    const c = (1 - s.t) * e.timeS * factor(s.edgeId);
    if (c < dist[s.edgeId]!) {
      dist[s.edgeId] = c;
      startOf.set(s.edgeId, s);
      heap.push(c, s.edgeId);
    }
  }

  while (heap.size > 0) {
    const { key, value: eid } = heap.pop()!;
    if (key > dist[eid]!) continue;
    if (key >= bestCost) break;
    const e = graph.edges[eid]!;
    for (const fid of graph.nodes[e.to]!.out) {
      if (constraints.blockedEdges.has(fid)) continue;
      if (constraints.bannedTurns.has(turnKey(eid, fid))) continue;
      if (isUTurn(graph, eid, fid) && !canUTurnAt(graph, eid)) continue;
      const f = graph.edges[fid]!;
      const base = key + turnPenaltyS(e, f);
      const end = endByEdge.get(fid);
      if (end) {
        const total = base + end.t * f.timeS * factor(fid);
        if (total < bestCost) {
          bestCost = total;
          bestEnd = { edge: eid, cand: end };
          bestSameEdge = null;
        }
      }
      const nd = base + f.timeS * factor(fid);
      if (nd < dist[fid]!) {
        dist[fid] = nd;
        prev[fid] = eid;
        heap.push(nd, fid);
      }
    }
  }

  if (bestSameEdge) {
    return { ok: true, route: assemble(graph, [bestSameEdge.start.edgeId], bestSameEdge.start, bestSameEdge.end) };
  }
  if (!bestEnd) return { ok: false, error: "no_route" };

  const chain: number[] = [bestEnd.cand.edgeId];
  let cur = bestEnd.edge;
  while (cur !== -1) {
    chain.push(cur);
    if (startOf.has(cur) && prev[cur] === -1) break;
    cur = prev[cur]!;
  }
  chain.reverse();
  const start = startOf.get(chain[0]!)!;
  return { ok: true, route: assemble(graph, chain, start, bestEnd.cand) };
}

function sliceGeometry(geom: readonly LngLat[], fromT: number, toT: number): LngLat[] {
  const total = geom.reduce((acc, p, i) => (i === 0 ? 0 : acc + distanceM(geom[i - 1]!, p)), 0);
  const a = fromT * total;
  const b = toT * total;
  const out: LngLat[] = [];
  let acc = 0;
  for (let i = 0; i < geom.length - 1; i++) {
    const p = geom[i]!;
    const q = geom[i + 1]!;
    const d = distanceM(p, q);
    const segStart = acc;
    const segEnd = acc + d;
    if (segEnd >= a && segStart <= b) {
      const t0 = d === 0 ? 0 : Math.max(0, (a - segStart) / d);
      const t1 = d === 0 ? 1 : Math.min(1, (b - segStart) / d);
      const p0: LngLat = [p[0] + (q[0] - p[0]) * t0, p[1] + (q[1] - p[1]) * t0];
      const p1: LngLat = [p[0] + (q[0] - p[0]) * t1, p[1] + (q[1] - p[1]) * t1];
      if (out.length === 0) out.push(p0);
      out.push(p1);
    }
    acc = segEnd;
  }
  return out.length >= 2 ? out : [geom[0]!, geom[geom.length - 1]!];
}

function assemble(graph: RoadGraph, chain: number[], start: SnapCandidate, end: SnapCandidate): Route {
  const coordinates: LngLat[] = [];
  let distance = 0;
  let duration = 0;
  const pieces: Array<{ edge: GraphEdge; lengthM: number; coords: LngLat[] }> = [];
  chain.forEach((eid, i) => {
    const e = graph.edges[eid]!;
    const t0 = i === 0 ? start.t : 0;
    const t1 = i === chain.length - 1 ? end.t : 1;
    const frac = Math.max(0, t1 - t0);
    const coords = sliceGeometry(e.geometry, t0, t1);
    pieces.push({ edge: e, lengthM: e.lengthM * frac, coords });
    distance += e.lengthM * frac;
    duration += e.timeS * frac;
    if (i > 0) duration += turnPenaltyS(graph.edges[chain[i - 1]!]!, e);
    for (const c of coords) {
      const last = coordinates[coordinates.length - 1];
      if (!last || last[0] !== c[0] || last[1] !== c[1]) coordinates.push(c);
    }
  });
  return {
    edges: chain,
    coordinates,
    distanceM: distance,
    durationS: duration,
    steps: buildSteps(pieces),
    start,
    end,
  };
}

function modifierFor(deg: number): RouteStep["modifier"] {
  const a = Math.abs(deg);
  if (a < 20) return "straight";
  const side = deg > 0 ? "right" : "left";
  if (a < 45) return `slight_${side}`;
  if (a < 135) return side;
  return `sharp_${side}`;
}

function buildSteps(pieces: Array<{ edge: GraphEdge; lengthM: number; coords: LngLat[] }>): RouteStep[] {
  const steps: RouteStep[] = [];
  if (pieces.length === 0) return steps;
  const first = pieces[0]!;
  steps.push({ type: "depart", modifier: null, roadName: first.edge.name, location: first.coords[0]!, distanceM: 0 });
  let current = steps[0]!;
  current.distanceM += first.lengthM;
  for (let i = 1; i < pieces.length; i++) {
    const prev = pieces[i - 1]!;
    const p = pieces[i]!;
    const turn = signedTurnDeg(prev.edge.endBearing, p.edge.startBearing);
    const nameChanged = (p.edge.name ?? "") !== (prev.edge.name ?? "");
    if (Math.abs(turn) >= 30 || nameChanged) {
      current = {
        type: Math.abs(turn) >= 30 ? "turn" : "continue",
        modifier: modifierFor(turn),
        roadName: p.edge.name,
        location: p.coords[0]!,
        distanceM: 0,
      };
      steps.push(current);
    }
    current.distanceM += p.lengthM;
  }
  const last = pieces[pieces.length - 1]!;
  steps.push({
    type: "arrive",
    modifier: null,
    roadName: last.edge.name,
    location: last.coords[last.coords.length - 1]!,
    distanceM: 0,
  });
  return steps;
}

export interface RouteViolation {
  kind: "blocked_edge" | "banned_turn" | "illegal_u_turn" | "disconnected";
  at: number;
}

/** Verifica as garantias de segurança de uma rota. Lista vazia = rota válida. */
export function validateRoute(graph: RoadGraph, r: Pick<Route, "edges">, c: RoutingConstraints): RouteViolation[] {
  const v: RouteViolation[] = [];
  r.edges.forEach((eid, i) => {
    if (c.blockedEdges.has(eid)) v.push({ kind: "blocked_edge", at: i });
    if (i === 0) return;
    const p = r.edges[i - 1]!;
    if (graph.edges[p]!.to !== graph.edges[eid]!.from) v.push({ kind: "disconnected", at: i });
    if (c.bannedTurns.has(turnKey(p, eid))) v.push({ kind: "banned_turn", at: i });
    if (isUTurn(graph, p, eid) && !canUTurnAt(graph, p)) v.push({ kind: "illegal_u_turn", at: i });
  });
  return v;
}

export interface AlternativesOptions extends RouteOptions {
  maxAlternatives?: number;
  /** Duração máxima relativa à melhor rota. */
  maxStretch?: number;
  /** Sobreposição máxima (fração da distância) com rotas já aceitas. */
  maxOverlap?: number;
}

/** Melhor rota + alternativas pelo método de penalização de arestas. */
export function routeWithAlternatives(
  index: EdgeGridIndex,
  origin: LngLat,
  destination: LngLat,
  opts: AlternativesOptions,
): { ok: true; routes: Route[] } | { ok: false; error: RouteError } {
  const graph = index.graphRef;
  const first = route(index, origin, destination, opts);
  if (!first.ok) return first;
  const routes = [first.route];
  const maxAlt = opts.maxAlternatives ?? 2;
  const stretch = opts.maxStretch ?? 1.6;
  const maxOverlap = opts.maxOverlap ?? 0.7;
  const penalty = new Map<number, number>();
  for (let attempt = 0; attempt < maxAlt * 3 && routes.length < maxAlt + 1; attempt++) {
    for (const r of routes) {
      for (const e of r.edges) {
        penalty.set(e, (penalty.get(e) ?? 1) * 1.5);
        const rev = graph.edges[e]!.reverseId;
        if (rev !== null) penalty.set(rev, (penalty.get(rev) ?? 1) * 1.5);
      }
    }
    const alt = route(index, origin, destination, { ...opts, edgeCostFactor: penalty });
    if (!alt.ok) break;
    const cand = alt.route;
    if (cand.durationS > first.route.durationS * stretch) break;
    const dup = routes.some((r) => overlapFraction(graph, r, cand) > maxOverlap);
    if (!dup) routes.push(cand);
  }
  return { ok: true, routes };
}

function overlapFraction(graph: RoadGraph, a: Route, b: Route): number {
  const segs = new Set(a.edges.map((e) => graph.edges[e]!.segmentId));
  let shared = 0;
  let total = 0;
  for (const e of b.edges) {
    const len = graph.edges[e]!.lengthM;
    total += len;
    if (segs.has(graph.edges[e]!.segmentId)) shared += len;
  }
  return total === 0 ? 1 : shared / total;
}
