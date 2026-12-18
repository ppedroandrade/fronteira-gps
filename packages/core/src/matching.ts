import { angleDiffDeg, bearingDeg, distanceM, projectOnLine, type LngLat } from "./geo";
import { EdgeGridIndex, turnKey, type RoadGraph } from "./graph";
import type { Restriction } from "./restrictions";

/**
 * Converte a geometria desenhada de uma restrição em elementos do grafo:
 * arestas dirigidas bloqueadas e pares de conversão proibidos.
 *
 * Princípio de segurança: se a restrição não puder ser associada ao grafo,
 * `matched` = false e o problema é exposto (painel e resposta de rotas).
 * Nunca falhamos silenciosamente.
 */
export interface RestrictionMatch {
  restrictionId: string;
  matched: boolean;
  blockedEdges: number[];
  bannedTurns: Array<[number, number]>;
  warnings: string[];
}

export interface MatchOptions {
  /** Distância máxima entre a via do grafo e a linha desenhada. */
  toleranceM?: number;
  /** Diferença angular máxima para considerar a aresta alinhada à linha. */
  maxBearingDiff?: number;
  /** Raio de busca do nó de interseção em conversões. */
  viaRadiusM?: number;
}

const DEFAULTS: Required<MatchOptions> = { toleranceM: 12, maxBearingDiff: 35, viaRadiusM: 30 };

type MatchableRestriction = Pick<Restriction, "id" | "type" | "geometry" | "direction">;

export function matchRestriction(
  index: EdgeGridIndex,
  r: MatchableRestriction,
  opts: MatchOptions = {},
): RestrictionMatch {
  const o = { ...DEFAULTS, ...opts };
  if (r.type === "turn_ban") return matchTurnBan(index.graphRef, r, o);
  return matchLinear(index, r, o);
}

function matchLinear(
  index: EdgeGridIndex,
  r: MatchableRestriction,
  o: Required<MatchOptions>,
): RestrictionMatch {
  const graph = index.graphRef;
  const line = r.geometry;
  const candidates = new Set<number>();
  // Amostra a linha a cada ~25 m para coletar candidatos.
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i]!;
    const b = line[i + 1]!;
    const steps = Math.max(1, Math.ceil(distanceM(a, b) / 25));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      for (const e of index.near([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], o.toleranceM + 60)) {
        candidates.add(e);
      }
    }
  }

  // "Sentidos fechados" em relação à ordem desenhada.
  const closesForward = r.type === "closure" ? r.direction !== "backward" : false;
  const closesBackward = r.type === "closure" ? r.direction !== "forward" : true; // one_way fecha o contrário

  const blocked = new Set<number>();
  for (const id of candidates) {
    const e = graph.edges[id]!;
    if (!edgeLiesOnLine(e.geometry, line, o)) continue;
    // Sentido da aresta relativo à linha desenhada (pelo ponto médio).
    const mid = midpoint(e.geometry);
    const proj = projectOnLine(mid, line);
    if (!proj) continue;
    const eb = localBearing(e.geometry, mid);
    const aligned = angleDiffDeg(eb, proj.bearing) <= o.maxBearingDiff;
    const opposed = angleDiffDeg(eb, (proj.bearing + 180) % 360) <= o.maxBearingDiff;
    if ((aligned && closesForward) || (opposed && closesBackward)) blocked.add(id);
  }

  const warnings: string[] = [];
  if (blocked.size === 0) {
    warnings.push(
      r.type === "one_way"
        ? "Nenhuma via no sentido proibido foi encontrada sob a linha (a via pode já ser mão única)."
        : "Nenhuma via do grafo coincide com a linha desenhada.",
    );
  }
  return {
    restrictionId: r.id,
    // Sentido único sobre via já mão única é válido e não bloqueia nada.
    matched: blocked.size > 0 || (r.type === "one_way" && anyEdgeUnder(index, candidates, line, o)),
    blockedEdges: [...blocked].sort((a, b) => a - b),
    bannedTurns: [],
    warnings,
  };
}

function anyEdgeUnder(
  index: EdgeGridIndex,
  candidates: Set<number>,
  line: readonly LngLat[],
  o: Required<MatchOptions>,
): boolean {
  for (const id of candidates) {
    if (edgeLiesOnLine(index.graphRef.edges[id]!.geometry, line, o)) return true;
  }
  return false;
}

/**
 * A aresta está "sobre" a linha se seus pontos internos (amostrados) ficam
 * dentro da tolerância e alinhados. Ignora as pontas para tolerar interseções.
 */
function edgeLiesOnLine(geom: readonly LngLat[], line: readonly LngLat[], o: Required<MatchOptions>): boolean {
  const samples = sampleInterior(geom, 5);
  if (samples.length === 0) return false;
  let inside = 0;
  for (const p of samples) {
    const proj = projectOnLine(p, line);
    if (!proj || proj.distanceM > o.toleranceM) continue;
    const eb = localBearing(geom, p);
    const d = angleDiffDeg(eb, proj.bearing);
    if (d <= o.maxBearingDiff || d >= 180 - o.maxBearingDiff) inside++;
  }
  // Exige que a maior parte da aresta esteja sob a linha (evita bloquear vias transversais).
  return inside / samples.length >= 0.6;
}

function sampleInterior(geom: readonly LngLat[], n: number): LngLat[] {
  const total = geom.reduce((acc, p, i) => (i === 0 ? 0 : acc + distanceM(geom[i - 1]!, p)), 0);
  if (total === 0) return [];
  const out: LngLat[] = [];
  for (let k = 1; k <= n; k++) out.push(pointAt(geom, (total * k) / (n + 1)));
  return out;
}

function pointAt(geom: readonly LngLat[], targetM: number): LngLat {
  let acc = 0;
  for (let i = 0; i < geom.length - 1; i++) {
    const a = geom[i]!;
    const b = geom[i + 1]!;
    const d = distanceM(a, b);
    if (acc + d >= targetM) {
      const t = d === 0 ? 0 : (targetM - acc) / d;
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }
    acc += d;
  }
  return geom[geom.length - 1]!;
}

function midpoint(geom: readonly LngLat[]): LngLat {
  const total = geom.reduce((acc, p, i) => (i === 0 ? 0 : acc + distanceM(geom[i - 1]!, p)), 0);
  return pointAt(geom, total / 2);
}

function localBearing(geom: readonly LngLat[], p: LngLat): number {
  const proj = projectOnLine(p, geom);
  return proj ? proj.bearing : bearingDeg(geom[0]!, geom[geom.length - 1]!);
}

function matchTurnBan(graph: RoadGraph, r: MatchableRestriction, o: Required<MatchOptions>): RestrictionMatch {
  const warnings: string[] = [];
  const g = r.geometry;
  const fromPt = g[0]!;
  const viaPt = g[Math.floor((g.length - 1) / 2)]!;
  const toPt = g[g.length - 1]!;

  // Nó de interseção mais próximo do ponto de via (com pelo menos uma entrada e uma saída).
  let via = -1;
  let viaDist = Infinity;
  for (const n of graph.nodes) {
    if (n.in.length === 0 || n.out.length === 0) continue;
    const d = distanceM(n.coord, viaPt);
    if (d < viaDist) {
      viaDist = d;
      via = n.id;
    }
  }
  if (via < 0 || viaDist > o.viaRadiusM) {
    return {
      restrictionId: r.id,
      matched: false,
      blockedEdges: [],
      bannedTurns: [],
      warnings: [`Nenhuma interseção a até ${o.viaRadiusM} m do ponto central.`],
    };
  }
  const node = graph.nodes[via]!;
  const fromDir = bearingDeg(node.coord, fromPt); // de onde o veículo vem
  const toDir = bearingDeg(node.coord, toPt); // para onde iria

  const pick = (ids: number[], dirOf: (id: number) => number, target: number) => {
    let best: number | null = null;
    let bestDiff = Infinity;
    for (const id of ids) {
      const d = angleDiffDeg(dirOf(id), target);
      if (d < bestDiff) {
        bestDiff = d;
        best = id;
      }
    }
    return bestDiff <= o.maxBearingDiff ? best : null;
  };

  // Para uma aresta de entrada, a direção "de onde vem" é o rumo oposto ao de chegada.
  const inEdge = pick(node.in, (id) => (graph.edges[id]!.endBearing + 180) % 360, fromDir);
  const outEdge = pick(node.out, (id) => graph.edges[id]!.startBearing, toDir);

  if (inEdge === null) warnings.push("Via de origem não encontrada na interseção.");
  if (outEdge === null) warnings.push("Via de destino não encontrada na interseção.");
  if (inEdge === null || outEdge === null) {
    return { restrictionId: r.id, matched: false, blockedEdges: [], bannedTurns: [], warnings };
  }
  return { restrictionId: r.id, matched: true, blockedEdges: [], bannedTurns: [[inEdge, outEdge]], warnings };
}

export interface RoutingConstraints {
  blockedEdges: Set<number>;
  bannedTurns: Set<string>;
}

export function buildConstraints(graph: RoadGraph, matches: RestrictionMatch[]): RoutingConstraints {
  const blockedEdges = new Set<number>();
  const bannedTurns = new Set<string>(graph.permanentBannedTurns);
  for (const m of matches) {
    for (const e of m.blockedEdges) blockedEdges.add(e);
    for (const [a, b] of m.bannedTurns) bannedTurns.add(turnKey(a, b));
  }
  return { blockedEdges, bannedTurns };
}
