import type { BuildGraphInput, NodeInput, OsmTurnRestrictionInput, WayInput } from "./graph";
import { isDrivable } from "./graph";

/**
 * Conversão da resposta JSON do Overpass API (out body; >; out skel qt;)
 * para a entrada do construtor de grafo.
 * Dados © colaboradores do OpenStreetMap, licença ODbL.
 */
interface OverpassElement {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  nodes?: number[];
  tags?: Record<string, string>;
  members?: Array<{ type: "node" | "way" | "relation"; ref: number; role: string }>;
}

export function overpassToGraphInput(json: { elements: OverpassElement[] }, source = "OpenStreetMap"): BuildGraphInput {
  const nodes: NodeInput[] = [];
  const ways: WayInput[] = [];
  const turnRestrictions: OsmTurnRestrictionInput[] = [];
  for (const el of json.elements) {
    if (el.type === "node" && el.lat !== undefined && el.lon !== undefined) {
      nodes.push({ id: String(el.id), lon: el.lon, lat: el.lat });
    } else if (el.type === "way" && el.nodes && el.tags && isDrivable(el.tags)) {
      ways.push({ id: String(el.id), nodes: el.nodes.map(String), tags: el.tags });
    } else if (el.type === "relation" && el.tags?.type === "restriction") {
      const r = el.tags["restriction:motorcar"] ?? el.tags.restriction;
      if (!r || el.tags.except?.includes("motorcar")) continue;
      const from = el.members?.find((m) => m.role === "from" && m.type === "way");
      const via = el.members?.find((m) => m.role === "via" && m.type === "node");
      const to = el.members?.find((m) => m.role === "to" && m.type === "way");
      // Restrições com "via" do tipo way são raras; ignoradas no MVP (documentado).
      if (!from || !via || !to) continue;
      const kind = r.startsWith("only_") ? "only" : r.startsWith("no_") ? "no" : null;
      if (!kind) continue;
      turnRestrictions.push({
        id: String(el.id),
        kind,
        fromWay: String(from.ref),
        viaNode: String(via.ref),
        toWay: String(to.ref),
        restriction: r,
      });
    }
  }
  return { nodes, ways, turnRestrictions, source };
}

/** Consulta Overpass QL para a área de operação. */
export function overpassQuery(b: { minLat: number; minLon: number; maxLat: number; maxLon: number }): string {
  const bbox = `${b.minLat},${b.minLon},${b.maxLat},${b.maxLon}`;
  return `[out:json][timeout:180];
(
  way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|road|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link)$"](${bbox});
  relation["type"="restriction"](${bbox});
);
out body;
>;
out skel qt;`;
}
