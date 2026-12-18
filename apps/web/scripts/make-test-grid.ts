/**
 * Gera uma malha viária SINTÉTICA (grade) no formato Overpass JSON, usada em
 * testes automatizados e demonstrações sem internet. NÃO representa as ruas
 * reais. A aplicação a exibe como "SIMULADO" (OSM_GRAPH_KIND=simulated).
 */
import { writeFileSync } from "node:fs";

const rows = Number(process.argv[3] ?? 8);
const cols = Number(process.argv[4] ?? 10);
const out = process.argv[2] ?? "test/fixtures/grid.osm.json";
const [lon0, lat0] = [-54.62, -25.52];
const elements: unknown[] = [];
const id = (r: number, c: number) => 1_000_000 + r * 1000 + c;
for (let r = 0; r < rows; r++)
  for (let c = 0; c < cols; c++)
    elements.push({ type: "node", id: id(r, c), lon: +(lon0 + c * 0.001).toFixed(6), lat: +(lat0 + r * 0.0009).toFixed(6) });
for (let r = 0; r < rows; r++)
  elements.push({
    type: "way",
    id: 2_000_000 + r,
    nodes: Array.from({ length: cols }, (_, c) => id(r, c)),
    tags: { highway: r % 3 === 0 ? "secondary" : "residential", name: `Rua Simulada ${r}` },
  });
for (let c = 0; c < cols; c++)
  elements.push({
    type: "way",
    id: 3_000_000 + c,
    nodes: Array.from({ length: rows }, (_, r) => id(r, c)),
    tags: { highway: "residential", name: `Av. Simulada ${c}`, ...(c === 4 ? { oneway: "yes" } : {}) },
  });
writeFileSync(out, JSON.stringify({ version: 0.6, generator: "fronteira-gps test grid (SIMULADO)", elements }));
console.log(`grade ${rows}x${cols} escrita em ${out}`);
