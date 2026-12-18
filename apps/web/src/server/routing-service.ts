import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import {
  buildConstraints,
  buildGraph,
  compareAccesses,
  EdgeGridIndex,
  isRestrictionInEffect,
  matchRestriction,
  overpassToGraphInput,
  type CrossingDirection,
  type LngLat,
  type Restriction,
  type RestrictionMatch,
  type RoadGraph,
  type Route,
} from "@fronteira/core";
import { env } from "./env";
import { ApiError } from "./http";
import { logger } from "./logger";
import { latestObservations, listAccesses } from "./repos/accesses";
import { listRestrictions } from "./repos/restrictions";

interface LoadedGraph {
  graph: RoadGraph;
  index: EdgeGridIndex;
  kind: "real" | "simulated";
  file: string;
  loadedAt: string;
}

const g = globalThis as unknown as {
  __fgpsGraph?: Promise<LoadedGraph | null>;
  __fgpsMatchCache?: Map<string, RestrictionMatch>;
  __fgpsRestrictions?: { at: number; data: Restriction[] };
};

export function graphFilePath(): string {
  // O arquivo é lido em tempo de execução; o comentário evita que o build rastreie o projeto inteiro.
  return path.resolve(/* turbopackIgnore: true */ process.cwd(), env().OSM_GRAPH_PATH);
}

async function loadGraph(): Promise<LoadedGraph | null> {
  const file = graphFilePath();
  try {
    await stat(file);
  } catch {
    logger.warn({ file }, "malha viária não encontrada; execute `pnpm osm:import`");
    return null;
  }
  const started = performance.now();
  const raw = JSON.parse(await readFile(file, "utf8"));
  const kind = env().OSM_GRAPH_KIND;
  const graph = buildGraph(overpassToGraphInput(raw, kind === "simulated" ? "SIMULADO (teste)" : "OpenStreetMap"));
  const index = new EdgeGridIndex(graph);
  logger.info(
    { file, nodes: graph.nodes.length, edges: graph.edges.length, ms: Math.round(performance.now() - started) },
    "malha viária carregada",
  );
  return { graph, index, kind, file, loadedAt: new Date().toISOString() };
}

export function getGraph(): Promise<LoadedGraph | null> {
  if (!g.__fgpsGraph) {
    g.__fgpsGraph = loadGraph().catch((err) => {
      logger.error({ err }, "falha ao carregar malha viária");
      g.__fgpsGraph = undefined;
      return null;
    });
  }
  return g.__fgpsGraph;
}

export function resetGraphCache() {
  g.__fgpsGraph = undefined;
  g.__fgpsMatchCache = undefined;
}

export async function requireGraph(): Promise<LoadedGraph> {
  const lg = await getGraph();
  if (!lg) {
    throw new ApiError(
      503,
      "graph_unavailable",
      "A malha viária ainda não foi importada. Rotas indisponíveis até a importação dos dados do OpenStreetMap.",
    );
  }
  return lg;
}

const RESTRICTIONS_TTL_MS = 10_000;

export async function activeRestrictions(): Promise<Restriction[]> {
  const c = g.__fgpsRestrictions;
  if (c && Date.now() - c.at < RESTRICTIONS_TTL_MS) return c.data;
  const data = await listRestrictions({ status: "active" });
  g.__fgpsRestrictions = { at: Date.now(), data };
  return data;
}

export function invalidateRestrictions() {
  g.__fgpsRestrictions = undefined;
}

export function matchFor(lg: LoadedGraph, r: Pick<Restriction, "id" | "type" | "geometry" | "direction" | "updatedAt">) {
  const cache = (g.__fgpsMatchCache ??= new Map());
  const key = `${r.id}|${r.updatedAt}|${lg.loadedAt}`;
  let m = cache.get(key);
  if (!m) {
    m = matchRestriction(lg.index, r);
    if (cache.size > 5000) cache.clear();
    cache.set(key, m);
  }
  return m;
}

/** Geometria das arestas afetadas por uma restrição (para pré-visualização no painel). */
export function matchGeometry(lg: LoadedGraph, m: RestrictionMatch) {
  return {
    blocked: m.blockedEdges.map((e) => lg.graph.edges[e]!.geometry),
    turns: m.bannedTurns.map(([a, b]) => [
      ...lg.graph.edges[a]!.geometry.slice(-2),
      ...lg.graph.edges[b]!.geometry.slice(1, 2),
    ]),
  };
}

export interface PlanInput {
  origin: LngLat;
  direction: CrossingDirection;
  at: Date;
  heading?: number;
}

const serializeRoute = (r: Route) => ({
  coordinates: r.coordinates.map(([x, y]) => [round(x), round(y)]),
  distanceM: Math.round(r.distanceM),
  durationS: Math.round(r.durationS),
  steps: r.steps.map((s) => ({ ...s, distanceM: Math.round(s.distanceM) })),
});
const round = (v: number) => Math.round(v * 1e6) / 1e6;

export async function planRoutes(input: PlanInput) {
  const lg = await requireGraph();
  const [restrictions, accesses, observations] = await Promise.all([
    activeRestrictions(),
    listAccesses(),
    latestObservations(),
  ]);
  const inEffect = restrictions.filter((r) => isRestrictionInEffect(r, input.at));
  const matches = inEffect.map((r) => matchFor(lg, r));
  const constraints = buildConstraints(lg.graph, matches);
  const includeUnvalidated = env().SHOW_UNVALIDATED_ACCESSES;

  const result = compareAccesses(lg.index, {
    origin: input.origin,
    direction: input.direction,
    accesses,
    observations,
    constraints,
    now: input.at,
    includeUnvalidated,
    originBearing: input.heading,
  });

  const warnings: Array<{ code: string; message: string; restrictionId?: string }> = [];
  for (const m of matches) {
    if (!m.matched) {
      warnings.push({
        code: "restriction_not_applied",
        restrictionId: m.restrictionId,
        message: "Uma restrição em vigor não pôde ser aplicada à malha viária e não foi considerada.",
      });
    }
  }
  if (result.discardedUnsafe > 0) {
    logger.error({ count: result.discardedUnsafe }, "rotas inseguras descartadas pela validação");
    warnings.push({ code: "unsafe_route_discarded", message: "Uma rota foi descartada pela verificação de segurança." });
  }
  const eligible = accesses.filter(
    (a) => a.direction === input.direction && (a.status === "validated" || (includeUnvalidated && a.status === "pending_validation")),
  );
  if (eligible.length === 0) {
    warnings.push({ code: "no_validated_access", message: "Nenhum acesso validado cadastrado para este sentido." });
  }

  return {
    generatedAt: new Date().toISOString(),
    at: input.at.toISOString(),
    direction: input.direction,
    basis: result.basis,
    graph: { kind: lg.kind, source: lg.graph.meta.source, loadedAt: lg.loadedAt },
    realtimeTraffic: "unavailable" as const,
    restrictionsInEffect: inEffect.length,
    restrictionsApplied: matches.filter((m) => m.matched).length,
    warnings,
    options: result.evaluations.map((e) => ({
      access: e.access,
      available: e.available,
      unavailableReason: e.unavailableReason,
      target: e.target,
      distanceM: e.distanceM === null ? null : Math.round(e.distanceM),
      driveTime: e.driveTime,
      queueLengthM: e.queueLengthM,
      queueWaitMinutes: e.queueWaitMinutes,
      crossingMinutes: e.crossingMinutes,
      totalMinutes: e.totalMinutes === null ? null : Math.round(e.totalMinutes * 10) / 10,
      totalIsPartial: e.totalIsPartial,
      route: e.route ? serializeRoute(e.route) : null,
      alternatives: e.alternatives.map(serializeRoute),
    })),
  };
}
