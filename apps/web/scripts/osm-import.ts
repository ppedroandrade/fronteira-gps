/**
 * Importa a malha viária da área de operação a partir do OpenStreetMap (Overpass API).
 *
 * Uso:
 *   pnpm osm:import                         # baixa do Overpass (OVERPASS_URL)
 *   pnpm osm:import --from-file dump.json   # importa um JSON do Overpass já baixado
 *   pnpm osm:import --out caminho.json      # destino alternativo
 *
 * Saída: data/osm/region.json (Overpass JSON bruto) + data/osm/region.meta.json.
 * Dados © colaboradores do OpenStreetMap, licença ODbL.
 */
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { buildGraph, OPERATION_BBOX, overpassQuery, overpassToGraphInput } from "@fronteira/core";

const { values } = parseArgs({
  options: {
    "from-file": { type: "string" },
    out: { type: "string" },
  },
});

const OVERPASS_URL = process.env.OVERPASS_URL ?? "https://overpass-api.de/api/interpreter";
const USER_AGENT = "fronteira-gps/0.1 (osm-import)";
const outFile = path.resolve(process.cwd(), values.out ?? process.env.OSM_GRAPH_PATH ?? "../../data/osm/region.json");
const metaFile = outFile.replace(/\.json$/, "") + ".meta.json";
const query = overpassQuery(OPERATION_BBOX);

interface OverpassJson {
  elements: Array<{ type: string }>;
}

async function download(): Promise<{ text: string; source: string }> {
  const maxAttempts = 5;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 240_000);
    try {
      console.log(`Baixando do Overpass (${OVERPASS_URL}), tentativa ${attempt}/${maxAttempts}…`);
      const res = await fetch(OVERPASS_URL, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": USER_AGENT },
        body: new URLSearchParams({ data: query }).toString(),
        signal: ctrl.signal,
      });
      if (res.status === 429 || res.status === 504 || res.status === 503) {
        const wait = Math.min(120, 10 * 2 ** (attempt - 1));
        console.warn(`Overpass respondeu ${res.status}; nova tentativa em ${wait}s.`);
        await new Promise((r) => setTimeout(r, wait * 1000));
        continue;
      }
      if (!res.ok) throw new Error(`Overpass respondeu HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
      return { text: await res.text(), source: OVERPASS_URL };
    } catch (e) {
      if (attempt === maxAttempts) throw e;
      const wait = 10 * attempt;
      console.warn(`Falha (${(e as Error).message}); nova tentativa em ${wait}s.`);
      await new Promise((r) => setTimeout(r, wait * 1000));
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error("Overpass indisponível após várias tentativas");
}

const { text, source } = values["from-file"]
  ? { text: await readFile(path.resolve(values["from-file"]), "utf8"), source: `arquivo: ${values["from-file"]}` }
  : await download();

let json: OverpassJson;
try {
  json = JSON.parse(text) as OverpassJson;
} catch {
  throw new Error("Resposta não é JSON válido (o Overpass pode ter retornado erro em XML/HTML).");
}
if (!json || !Array.isArray(json.elements) || json.elements.length === 0) {
  throw new Error("JSON sem elementos: verifique a consulta ou a área.");
}

const counts = { nodes: 0, ways: 0, relations: 0 };
for (const el of json.elements) {
  if (el.type === "node") counts.nodes++;
  else if (el.type === "way") counts.ways++;
  else if (el.type === "relation") counts.relations++;
}
if (counts.ways === 0 || counts.nodes === 0) throw new Error("Nenhuma via/nó encontrado no JSON.");

const graph = buildGraph(overpassToGraphInput(json as never));
if (graph.edges.length === 0) throw new Error("Nenhuma aresta carroçável construída a partir dos dados.");

await mkdir(path.dirname(outFile), { recursive: true });
const tmp = `${outFile}.tmp-${process.pid}`;
await writeFile(tmp, text);
await rename(tmp, outFile);

const meta = {
  source,
  query,
  bbox: OPERATION_BBOX,
  downloadedAt: new Date().toISOString(),
  counts: {
    ...counts,
    graphNodes: graph.nodes.length,
    graphEdges: graph.edges.length,
    osmTurnRestrictions: graph.permanentBannedTurns.size,
  },
  license: "ODbL © OpenStreetMap contributors",
};
const tmpMeta = `${metaFile}.tmp-${process.pid}`;
await writeFile(tmpMeta, JSON.stringify(meta, null, 2));
await rename(tmpMeta, metaFile);

console.log(
  `OK: ${counts.ways} vias, ${counts.nodes} nós, ${counts.relations} relações → grafo com ` +
    `${graph.nodes.length} vértices e ${graph.edges.length} arestas.`,
);
console.log(`Gravado em ${outFile}`);
console.log("Reinicie a aplicação para carregar a nova malha.");
