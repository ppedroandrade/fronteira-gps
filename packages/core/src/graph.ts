import { bearingDeg, distanceM, lineLengthM, type LngLat } from "./geo";

/**
 * Grafo viário dirigido construído a partir de vias no formato OSM.
 *
 * - Nós de interseção (nós compartilhados por mais de uma via ou extremidades)
 *   viram vértices; o restante vira geometria das arestas.
 * - Cada trecho entre dois vértices gera até duas arestas dirigidas
 *   (uma por sentido permitido). Arestas opostas do mesmo trecho
 *   compartilham `segmentId`.
 */
export interface NodeInput {
  id: string;
  lon: number;
  lat: number;
}

export interface WayInput {
  id: string;
  nodes: string[];
  tags: Record<string, string>;
}

/** Restrição de conversão vinda do próprio OSM (relação type=restriction). */
export interface OsmTurnRestrictionInput {
  id: string;
  kind: "no" | "only";
  fromWay: string;
  viaNode: string;
  toWay: string;
  restriction: string;
}

export interface GraphEdge {
  id: number;
  segmentId: number;
  from: number;
  to: number;
  wayId: string;
  name: string | null;
  highway: string;
  geometry: LngLat[];
  lengthM: number;
  speedKmh: number;
  timeS: number;
  /** Rumo de saída (início) e de chegada (fim) da aresta. */
  startBearing: number;
  endBearing: number;
  /** id da aresta oposta (mesmo trecho, sentido contrário), se existir. */
  reverseId: number | null;
}

export interface GraphNode {
  id: number;
  osmId: string;
  coord: LngLat;
  out: number[];
  in: number[];
}

export interface RoadGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
  /** Conversões proibidas permanentes (OSM), chave `${fromEdge}>${toEdge}`. */
  permanentBannedTurns: Set<string>;
  segmentCount: number;
  meta: { source: string; builtAt: string; wayCount: number };
}

export const DRIVABLE_HIGHWAYS: Record<string, number> = {
  motorway: 80,
  trunk: 60,
  primary: 45,
  secondary: 40,
  tertiary: 35,
  unclassified: 30,
  residential: 25,
  living_street: 10,
  service: 15,
  motorway_link: 40,
  trunk_link: 35,
  primary_link: 30,
  secondary_link: 30,
  tertiary_link: 25,
  road: 20,
};

const EXCLUDED_SERVICE = new Set(["parking_aisle", "driveway", "drive-through", "emergency_access"]);
const NO_ACCESS = new Set(["no", "private", "agricultural", "forestry", "delivery", "emergency"]);

export function isDrivable(tags: Record<string, string>): boolean {
  const hw = tags.highway;
  if (!hw || !(hw in DRIVABLE_HIGHWAYS)) return false;
  if (tags.area === "yes") return false;
  if (hw === "service" && tags.service && EXCLUDED_SERVICE.has(tags.service)) return false;
  const access = tags.motor_vehicle ?? tags.motorcar ?? tags.vehicle ?? tags.access;
  if (access && NO_ACCESS.has(access)) return false;
  return true;
}

/** "forward" | "backward" | "both" a partir das tags OSM. */
export function osmOneway(tags: Record<string, string>): "forward" | "backward" | "both" {
  const ow = tags["oneway:motor_vehicle"] ?? tags["oneway:motorcar"] ?? tags.oneway;
  if (ow === "-1" || ow === "reverse") return "backward";
  if (ow === "yes" || ow === "true" || ow === "1") return "forward";
  if (ow === "no" || ow === "false" || ow === "0") return "both";
  if (tags.junction === "roundabout" || tags.junction === "circular") return "forward";
  if (tags.highway === "motorway") return "forward";
  return "both";
}

export function parseMaxSpeedKmh(v: string | undefined): number | null {
  if (!v) return null;
  const m = /^\s*(\d+(?:\.\d+)?)\s*(mph|km\/h|kmh)?\s*$/i.exec(v);
  if (!m) return null;
  const n = Number(m[1]);
  return m[2]?.toLowerCase() === "mph" ? n * 1.609 : n;
}

/** Velocidade estimada (km/h) sem dados de trânsito em tempo real. */
export function estimatedSpeedKmh(tags: Record<string, string>): number {
  const base = DRIVABLE_HIGHWAYS[tags.highway ?? ""] ?? 20;
  const max = parseMaxSpeedKmh(tags.maxspeed);
  if (max === null) return base;
  // Em área urbana a velocidade praticada costuma ficar abaixo do limite.
  return Math.max(5, Math.min(max * 0.85, 80));
}

export interface BuildGraphInput {
  nodes: NodeInput[];
  ways: WayInput[];
  turnRestrictions?: OsmTurnRestrictionInput[];
  source?: string;
}

export function buildGraph(input: BuildGraphInput): RoadGraph {
  const coordById = new Map<string, LngLat>();
  for (const n of input.nodes) coordById.set(n.id, [n.lon, n.lat]);

  const ways = input.ways.filter((w) => isDrivable(w.tags) && w.nodes.length >= 2);

  // Contagem de uso de nós para achar interseções.
  const usage = new Map<string, number>();
  for (const w of ways) {
    w.nodes.forEach((id, i) => {
      const isEnd = i === 0 || i === w.nodes.length - 1;
      usage.set(id, (usage.get(id) ?? 0) + (isEnd ? 2 : 1));
    });
  }

  const nodes: GraphNode[] = [];
  const nodeIndex = new Map<string, number>();
  const vertex = (osmId: string): number => {
    let idx = nodeIndex.get(osmId);
    if (idx === undefined) {
      const coord = coordById.get(osmId)!;
      idx = nodes.length;
      nodes.push({ id: idx, osmId, coord, out: [], in: [] });
      nodeIndex.set(osmId, idx);
    }
    return idx;
  };

  const edges: GraphEdge[] = [];
  let segmentId = 0;
  const addEdge = (
    from: number,
    to: number,
    geometry: LngLat[],
    way: WayInput,
    seg: number,
  ): number => {
    const lengthM = lineLengthM(geometry);
    const speedKmh = estimatedSpeedKmh(way.tags);
    const n = geometry.length;
    const edge: GraphEdge = {
      id: edges.length,
      segmentId: seg,
      from,
      to,
      wayId: way.id,
      name: way.tags.name ?? way.tags.ref ?? null,
      highway: way.tags.highway!,
      geometry,
      lengthM,
      speedKmh,
      timeS: lengthM / (speedKmh / 3.6),
      startBearing: bearingDeg(geometry[0]!, geometry[1]!),
      endBearing: bearingDeg(geometry[n - 2]!, geometry[n - 1]!),
      reverseId: null,
    };
    edges.push(edge);
    nodes[from]!.out.push(edge.id);
    nodes[to]!.in.push(edge.id);
    return edge.id;
  };

  for (const w of ways) {
    if (w.nodes.some((id) => !coordById.has(id))) continue; // via incompleta no recorte
    const dir = osmOneway(w.tags);
    let start = 0;
    for (let i = 1; i < w.nodes.length; i++) {
      const isLast = i === w.nodes.length - 1;
      if (!isLast && (usage.get(w.nodes[i]!) ?? 0) < 2) continue;
      const ids = w.nodes.slice(start, i + 1);
      const geometry = ids.map((id) => coordById.get(id)!);
      start = i;
      if (lineLengthM(geometry) < 0.5) continue; // nós duplicados
      const a = vertex(ids[0]!);
      const b = vertex(ids[ids.length - 1]!);
      if (a === b) continue; // laço degenerado
      const seg = segmentId++;
      let fwd: number | null = null;
      let bwd: number | null = null;
      if (dir !== "backward") fwd = addEdge(a, b, geometry, w, seg);
      if (dir !== "forward") bwd = addEdge(b, a, [...geometry].reverse(), w, seg);
      if (fwd !== null && bwd !== null) {
        edges[fwd]!.reverseId = bwd;
        edges[bwd]!.reverseId = fwd;
      }
    }
  }

  const permanentBannedTurns = new Set<string>();
  for (const tr of input.turnRestrictions ?? []) {
    const via = nodeIndex.get(tr.viaNode);
    if (via === undefined) continue;
    const node = nodes[via]!;
    const fromEdges = node.in.filter((e) => edges[e]!.wayId === tr.fromWay);
    const outEdges = node.out;
    for (const fe of fromEdges) {
      for (const oe of outEdges) {
        const toThisWay = edges[oe]!.wayId === tr.toWay;
        const banned = tr.kind === "no" ? toThisWay : !toThisWay;
        if (banned) permanentBannedTurns.add(turnKey(fe, oe));
      }
    }
  }

  return {
    nodes,
    edges,
    permanentBannedTurns,
    segmentCount: segmentId,
    meta: { source: input.source ?? "unknown", builtAt: new Date().toISOString(), wayCount: ways.length },
  };
}

export const turnKey = (fromEdge: number, toEdge: number) => `${fromEdge}>${toEdge}`;

/** Índice espacial simples em grade para busca de arestas próximas. */
export class EdgeGridIndex {
  private readonly cells = new Map<string, number[]>();
  constructor(
    private readonly graph: RoadGraph,
    private readonly cellDeg = 0.002,
  ) {
    for (const e of graph.edges) {
      const keys = new Set<string>();
      for (let i = 0; i < e.geometry.length - 1; i++) {
        const a = e.geometry[i]!;
        const b = e.geometry[i + 1]!;
        const steps = Math.max(1, Math.ceil(distanceM(a, b) / 50));
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          keys.add(this.key([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]));
        }
      }
      for (const k of keys) {
        let arr = this.cells.get(k);
        if (!arr) this.cells.set(k, (arr = []));
        arr.push(e.id);
      }
    }
  }

  private key(p: LngLat): string {
    return `${Math.floor(p[0] / this.cellDeg)}:${Math.floor(p[1] / this.cellDeg)}`;
  }

  /** Arestas cujas células estão a até `radiusM` do ponto (candidatos, sem filtro fino). */
  near(p: LngLat, radiusM: number): number[] {
    const rDeg = radiusM / 111_000 / Math.cos((p[1] * Math.PI) / 180);
    const r = Math.ceil(rDeg / this.cellDeg);
    const cx = Math.floor(p[0] / this.cellDeg);
    const cy = Math.floor(p[1] / this.cellDeg);
    const out = new Set<number>();
    for (let dx = -r; dx <= r; dx++) {
      for (let dy = -r; dy <= r; dy++) {
        for (const e of this.cells.get(`${cx + dx}:${cy + dy}`) ?? []) out.add(e);
      }
    }
    return [...out];
  }

  get graphRef(): RoadGraph {
    return this.graph;
  }
}
