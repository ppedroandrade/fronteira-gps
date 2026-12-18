import { describe, expect, it } from "vitest";
import { matchRestriction } from "../src";
import { at, gridGraph, mid } from "./fixtures";

describe("associação de restrições ao grafo", () => {
  it("bloqueio cobre apenas a via desenhada, não as transversais", () => {
    const { graph, index } = gridGraph({ rows: 3, cols: 5 });
    const m = matchRestriction(index, { id: "a", type: "closure", direction: "both", geometry: [at(1, 1), at(1, 3)] });
    expect(m.matched).toBe(true);
    const names = new Set(m.blockedEdges.map((e) => graph.edges[e]!.name));
    expect(names).toEqual(new Set(["Rua R1"]));
    expect(m.blockedEdges).toHaveLength(4); // 2 trechos x 2 sentidos
  });

  it("tolera desenho levemente deslocado (≈5 m)", () => {
    const { index } = gridGraph({ rows: 3, cols: 5 });
    const off = (p: readonly [number, number]) => [p[0], p[1] + 0.00004] as const;
    const m = matchRestriction(index, { id: "a", type: "closure", direction: "both", geometry: [off(at(1, 1)), off(at(1, 2))] });
    expect(m.blockedEdges).toHaveLength(2);
  });

  it("linha fora de qualquer via não associa e gera aviso", () => {
    const { index } = gridGraph({ rows: 3, cols: 5 });
    const m = matchRestriction(index, {
      id: "a",
      type: "closure",
      direction: "both",
      geometry: [mid(at(0, 1), at(1, 1)).map((v, i) => v + (i === 0 ? 0.0004 : 0)) as [number, number], mid(at(0, 2), at(1, 2))],
    });
    expect(m.matched).toBe(false);
    expect(m.warnings.length).toBeGreaterThan(0);
  });

  it("conversão com interseção distante não associa", () => {
    const { index } = gridGraph({ rows: 3, cols: 3 });
    const m = matchRestriction(index, {
      id: "t",
      type: "turn_ban",
      direction: "both",
      geometry: [at(0, 1), mid(at(1, 1), at(1, 2)), at(1, 2)],
    });
    expect(m.matched).toBe(false);
  });
});
