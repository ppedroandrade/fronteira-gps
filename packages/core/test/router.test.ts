import { describe, expect, it } from "vitest";
import {
  buildConstraints,
  matchRestriction,
  route,
  routeWithAlternatives,
  turnKey,
  validateRoute,
  type RoadGraph,
} from "../src";
import { at, empty, gridGraph, mid } from "./fixtures";

const namesOf = (g: RoadGraph, edges: number[]) => [...new Set(edges.map((e) => g.edges[e]!.name))];
const edgeBetween = (g: RoadGraph, a: [number, number], b: [number, number]) => {
  const [fa, fb] = [at(...a), at(...b)];
  return g.edges.find(
    (e) =>
      Math.abs(e.geometry[0]![0] - fa[0]) < 1e-9 &&
      Math.abs(e.geometry[0]![1] - fa[1]) < 1e-9 &&
      Math.abs(e.geometry[e.geometry.length - 1]![0] - fb[0]) < 1e-9 &&
      Math.abs(e.geometry[e.geometry.length - 1]![1] - fb[1]) < 1e-9,
  )!;
};

describe("motor de rotas", () => {
  it("encontra o caminho reto sem restrições", () => {
    const { graph, index } = gridGraph({ rows: 3, cols: 5 });
    const r = route(index, mid(at(1, 0), at(1, 1)), mid(at(1, 3), at(1, 4)), { constraints: empty() });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(namesOf(graph, r.route.edges)).toEqual(["Rua R1"]);
    expect(r.route.distanceM).toBeGreaterThan(280);
    expect(r.route.distanceM).toBeLessThan(320);
    expect(r.route.steps[0]!.type).toBe("depart");
    expect(r.route.steps.at(-1)!.type).toBe("arrive");
  });

  it("desvia de trecho bloqueado (cones) e nunca o atravessa", () => {
    const { graph, index } = gridGraph({ rows: 3, cols: 5 });
    const m = matchRestriction(index, {
      id: "cones",
      type: "closure",
      direction: "both",
      geometry: [at(1, 2), at(1, 3)],
    });
    expect(m.matched).toBe(true);
    expect(m.blockedEdges).toHaveLength(2); // dois sentidos do mesmo trecho
    const constraints = buildConstraints(graph, [m]);
    const r = route(index, mid(at(1, 0), at(1, 1)), mid(at(1, 3), at(1, 4)), { constraints });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    for (const e of m.blockedEdges) expect(r.route.edges).not.toContain(e);
    expect(validateRoute(graph, r.route, constraints)).toEqual([]);
    expect(namesOf(graph, r.route.edges).length).toBeGreaterThan(1);
  });

  it("bloqueio em um único sentido mantém o outro sentido utilizável", () => {
    const { graph, index } = gridGraph({ rows: 3, cols: 5 });
    // Fecha somente o sentido oeste→leste (forward) da Rua R1 entre C2 e C3.
    const m = matchRestriction(index, { id: "x", type: "closure", direction: "forward", geometry: [at(1, 2), at(1, 3)] });
    expect(m.blockedEdges).toHaveLength(1);
    const constraints = buildConstraints(graph, [m]);
    const east = route(index, mid(at(1, 0), at(1, 1)), mid(at(1, 3), at(1, 4)), { constraints });
    const west = route(index, mid(at(1, 3), at(1, 4)), mid(at(1, 0), at(1, 1)), { constraints });
    expect(east.ok && west.ok).toBe(true);
    if (!east.ok || !west.ok) return;
    expect(east.route.edges).not.toContain(m.blockedEdges[0]);
    expect(namesOf(graph, west.route.edges)).toEqual(["Rua R1"]);
  });

  it("respeita sentido único local (desenhado no sentido permitido)", () => {
    const { graph, index } = gridGraph({ rows: 3, cols: 5 });
    // Só é permitido leste→oeste: desenha-se de C4 para C0.
    const m = matchRestriction(index, { id: "ow", type: "one_way", direction: "forward", geometry: [at(1, 4), at(1, 0)] });
    expect(m.matched).toBe(true);
    const constraints = buildConstraints(graph, [m]);
    const r = route(index, mid(at(1, 0), at(1, 1)), mid(at(1, 3), at(1, 4)), { constraints });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(validateRoute(graph, r.route, constraints)).toEqual([]);
    // Nenhuma aresta da Rua R1 no sentido leste.
    for (const e of r.route.edges) {
      const edge = graph.edges[e]!;
      if (edge.name === "Rua R1") expect(edge.startBearing > 180).toBe(true);
    }
  });

  it("respeita mão única do OSM", () => {
    const { graph, index } = gridGraph({ rows: 3, cols: 5, rowOneway: { 1: "backward" } });
    const r = route(index, mid(at(1, 0), at(1, 1)), mid(at(1, 3), at(1, 4)), { constraints: empty() });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    for (const e of r.route.edges) {
      const edge = graph.edges[e]!;
      if (edge.name === "Rua R1") expect(edge.startBearing > 180).toBe(true);
    }
  });

  it("conversão proibida força outro caminho", () => {
    const { graph, index } = gridGraph({ rows: 3, cols: 3 });
    // Origem: Av C1 indo para norte (entre linha 0 e 1). Destino: Rua R1 a leste.
    const origin = mid(at(0, 1), at(1, 1));
    const dest = mid(at(1, 1), at(1, 2));
    const free = route(index, origin, dest, { constraints: empty(), originBearing: 0 });
    expect(free.ok).toBe(true);
    if (!free.ok) return;
    expect(free.route.edges).toHaveLength(2); // vira à direita direto

    const ban = matchRestriction(index, {
      id: "no-right",
      type: "turn_ban",
      direction: "both",
      geometry: [mid(at(0, 1), at(1, 1)), at(1, 1), mid(at(1, 1), at(1, 2))],
    });
    expect(ban.matched).toBe(true);
    expect(ban.bannedTurns).toHaveLength(1);
    const constraints = buildConstraints(graph, [ban]);
    const r = route(index, origin, dest, { constraints, originBearing: 0 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(validateRoute(graph, r.route, constraints)).toEqual([]);
    expect(r.route.edges.length).toBeGreaterThan(2);
    const [inE, outE] = ban.bannedTurns[0]!;
    const idx = r.route.edges.indexOf(inE);
    if (idx >= 0) expect(r.route.edges[idx + 1]).not.toBe(outE);
  });

  it("restrição de conversão do OSM (only_straight_on)", () => {
    const { graph, index } = gridGraph({
      rows: 3,
      cols: 3,
      turnRestrictions: [{ id: "r1", kind: "only", fromWay: "col1", viaNode: "n1_1", toWay: "col1", restriction: "only_straight_on" }],
    });
    expect(graph.permanentBannedTurns.size).toBeGreaterThan(0);
    const constraints = buildConstraints(graph, []);
    const r = route(index, mid(at(0, 1), at(1, 1)), mid(at(1, 1), at(1, 2)), { constraints, originBearing: 0 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(validateRoute(graph, r.route, constraints)).toEqual([]);
    expect(r.route.edges.length).toBeGreaterThan(2);
  });

  it("não faz retorno proibido no meio da via", () => {
    const { graph, index } = gridGraph({ rows: 3, cols: 5 });
    // Origem indo para leste; destino logo atrás.
    const r = route(index, mid(at(1, 2), at(1, 3)), mid(at(1, 1), at(1, 2)), { constraints: empty(), originBearing: 90 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    for (let i = 1; i < r.route.edges.length; i++) {
      expect(graph.edges[r.route.edges[i - 1]!]!.reverseId).not.toBe(r.route.edges[i]);
    }
  });

  it("retorna no_route quando o destino fica isolado por bloqueios", () => {
    const { graph, index } = gridGraph({ rows: 3, cols: 3 });
    // Isola o nó (1,1) por completo cercando o destino na Av C1 entre (1,1) e (2,1).
    const closures = [
      [at(0, 1), at(1, 1)],
      [at(1, 0), at(1, 1)],
      [at(1, 1), at(1, 2)],
      [at(2, 0), at(2, 1)],
      [at(2, 1), at(2, 2)],
    ].map((g, i) => matchRestriction(index, { id: `c${i}`, type: "closure", direction: "both", geometry: g }));
    const constraints = buildConstraints(graph, closures);
    const r = route(index, mid(at(0, 0), at(0, 1)), mid(at(1, 1), at(2, 1)), { constraints });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error).toBe("no_route");
  });

  it("origem longe da malha é rejeitada", () => {
    const { index } = gridGraph({ rows: 2, cols: 2 });
    const r = route(index, [-54.69, -25.59], at(0, 0), { constraints: empty() });
    expect(r).toEqual({ ok: false, error: "origin_not_on_network" });
  });

  it("gera alternativas distintas e todas seguras", () => {
    const { graph, index } = gridGraph({ rows: 4, cols: 6 });
    const m = matchRestriction(index, { id: "c", type: "closure", direction: "both", geometry: [at(2, 2), at(2, 3)] });
    const constraints = buildConstraints(graph, [m]);
    const res = routeWithAlternatives(index, mid(at(1, 0), at(1, 1)), mid(at(2, 4), at(2, 5)), {
      constraints,
      maxAlternatives: 2,
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.routes.length).toBeGreaterThanOrEqual(2);
    for (const r of res.routes) expect(validateRoute(graph, r, constraints)).toEqual([]);
    const keys = res.routes.map((r) => r.edges.join(","));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("validateRoute detecta violações", () => {
    const { graph } = gridGraph({ rows: 2, cols: 3 });
    const e0 = edgeBetween(graph, [0, 0], [0, 1]);
    const e1 = edgeBetween(graph, [0, 1], [0, 2]);
    const c = { blockedEdges: new Set([e1.id]), bannedTurns: new Set([turnKey(e0.id, e1.id)]) };
    const kinds = validateRoute(graph, { edges: [e0.id, e1.id] }, c).map((v) => v.kind);
    expect(kinds).toContain("blocked_edge");
    expect(kinds).toContain("banned_turn");
    expect(validateRoute(graph, { edges: [e0.id, e0.reverseId!] }, empty()).map((v) => v.kind)).toContain("illegal_u_turn");
  });
});
