import { buildGraph, EdgeGridIndex, type LngLat, type WayInput, type NodeInput, type OsmTurnRestrictionInput } from "../src";

/** Origem da grade sintética: dentro da área de operação. */
export const ORIGIN: LngLat = [-54.62, -25.52];
const DLON = 0.001; // ~100 m
const DLAT = 0.0009; // ~100 m

export const nodeId = (r: number, c: number) => `n${r}_${c}`;
export const at = (r: number, c: number): LngLat => [ORIGIN[0] + c * DLON, ORIGIN[1] + r * DLAT];

export interface GridOptions {
  rows: number;
  cols: number;
  /** Ruas horizontais (linha r) em mão única leste (forward) ou oeste (backward). */
  rowOneway?: Record<number, "forward" | "backward">;
  colOneway?: Record<number, "forward" | "backward">;
  turnRestrictions?: OsmTurnRestrictionInput[];
}

/**
 * Grade: ruas horizontais "Rua R{r}" (oeste→leste) e verticais "Av C{c}" (sul→norte).
 * Cada rua é uma via OSM única com vários nós.
 */
export function gridGraph(o: GridOptions) {
  const nodes: NodeInput[] = [];
  for (let r = 0; r < o.rows; r++)
    for (let c = 0; c < o.cols; c++) {
      const [lon, lat] = at(r, c);
      nodes.push({ id: nodeId(r, c), lon, lat });
    }
  const ways: WayInput[] = [];
  for (let r = 0; r < o.rows; r++) {
    const tags: Record<string, string> = { highway: "residential", name: `Rua R${r}` };
    const ow = o.rowOneway?.[r];
    if (ow) tags.oneway = ow === "forward" ? "yes" : "-1";
    ways.push({ id: `row${r}`, nodes: Array.from({ length: o.cols }, (_, c) => nodeId(r, c)), tags });
  }
  for (let c = 0; c < o.cols; c++) {
    const tags: Record<string, string> = { highway: "residential", name: `Av C${c}` };
    const ow = o.colOneway?.[c];
    if (ow) tags.oneway = ow === "forward" ? "yes" : "-1";
    ways.push({ id: `col${c}`, nodes: Array.from({ length: o.rows }, (_, r) => nodeId(r, c)), tags });
  }
  const graph = buildGraph({ nodes, ways, turnRestrictions: o.turnRestrictions, source: "test-grid" });
  return { graph, index: new EdgeGridIndex(graph) };
}

/** Ponto a meio caminho entre dois nós da grade. */
export const mid = (a: LngLat, b: LngLat): LngLat => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

export const empty = () => ({ blockedEdges: new Set<number>(), bannedTurns: new Set<string>() });
