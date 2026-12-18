import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { route, turnKey, validateRoute, type RoutingConstraints } from "../src";
import { at, gridGraph, mid } from "./fixtures";

/**
 * Propriedade central do produto: para QUALQUER combinação de bloqueios e
 * conversões proibidas, a rota retornada (se existir) não viola nenhuma delas.
 * Além disso, se a busca diz "sem rota", confirmamos por BFS que de fato não há.
 */
describe("propriedades de segurança do roteamento", () => {
  const { graph, index } = gridGraph({ rows: 5, cols: 5, rowOneway: { 2: "forward" }, colOneway: { 3: "backward" } });
  const E = graph.edges.length;

  const arb = fc.record({
    blocked: fc.uniqueArray(fc.integer({ min: 0, max: E - 1 }), { maxLength: Math.floor(E / 3) }),
    turnsSeed: fc.uniqueArray(fc.integer({ min: 0, max: E - 1 }), { maxLength: 15 }),
    o: fc.tuple(fc.integer({ min: 0, max: 4 }), fc.integer({ min: 0, max: 3 })),
    d: fc.tuple(fc.integer({ min: 0, max: 4 }), fc.integer({ min: 0, max: 3 })),
  });

  it("nunca recomenda trecho bloqueado, conversão proibida ou retorno ilegal", () => {
    fc.assert(
      fc.property(arb, ({ blocked, turnsSeed, o, d }) => {
        const bannedTurns = new Set<string>();
        for (const eid of turnsSeed) {
          const e = graph.edges[eid]!;
          for (const out of graph.nodes[e.to]!.out) if (out !== e.reverseId) bannedTurns.add(turnKey(eid, out));
        }
        const c: RoutingConstraints = { blockedEdges: new Set(blocked), bannedTurns };
        const origin = mid(at(o[0], o[1]), at(o[0], o[1] + 1));
        const dest = mid(at(d[0], d[1]), at(d[0], d[1] + 1));
        const r = route(index, origin, dest, { constraints: c });
        if (r.ok) {
          expect(validateRoute(graph, r.route, c)).toEqual([]);
          for (const e of r.route.edges) expect(c.blockedEdges.has(e)).toBe(false);
        }
      }),
      { numRuns: 400 },
    );
  });

  it("'sem rota' só quando realmente não existe caminho legal", () => {
    fc.assert(
      fc.property(arb, ({ blocked, o, d }) => {
        const c: RoutingConstraints = { blockedEdges: new Set(blocked), bannedTurns: new Set() };
        const origin = mid(at(o[0], o[1]), at(o[0], o[1] + 1));
        const dest = mid(at(d[0], d[1]), at(d[0], d[1] + 1));
        const r = route(index, origin, dest, { constraints: c });
        if (r.ok || r.error !== "no_route") return;
        // BFS em arestas (mesmas regras de U-turn) confirmando inalcançabilidade.
        const startEdges = graph.edges.filter((e) => !c.blockedEdges.has(e.id) && e.segmentId === segAt(origin));
        const goalSeg = segAt(dest);
        const seen = new Set<number>();
        const queue = startEdges.map((e) => e.id);
        let reachable = false;
        while (queue.length) {
          const eid = queue.shift()!;
          if (seen.has(eid)) continue;
          seen.add(eid);
          const e = graph.edges[eid]!;
          for (const f of graph.nodes[e.to]!.out) {
            if (c.blockedEdges.has(f)) continue;
            const dead = graph.nodes[e.to]!.out.every((x) => x === e.reverseId);
            if (f === e.reverseId && !dead) continue;
            if (graph.edges[f]!.segmentId === goalSeg) reachable = true;
            queue.push(f);
          }
        }
        expect(reachable).toBe(false);
      }),
      { numRuns: 300 },
    );
  });

  function segAt(p: readonly [number, number]): number {
    let best = -1;
    let bd = Infinity;
    for (const e of graph.edges) {
      const m = mid(e.geometry[0]!, e.geometry[e.geometry.length - 1]!);
      const dd = (m[0] - p[0]) ** 2 + (m[1] - p[1]) ** 2;
      if (dd < bd) {
        bd = dd;
        best = e.segmentId;
      }
    }
    return best;
  }
});
