import { describe, expect, it } from "vitest";
import {
  compareAccesses,
  overpassToGraphInput,
  buildGraph,
  queueValues,
  reportConfidence,
  reportExpiresAt,
  type AccessPoint,
  type QueueObservation,
} from "../src";
import { at, empty, gridGraph, mid } from "./fixtures";

const NOW = new Date("2026-12-18T12:00:00-03:00");

const access = (over: Partial<AccessPoint>): AccessPoint => ({
  id: "a",
  slug: "a",
  name: "Acesso A",
  description: null,
  direction: "to_brazil",
  entryPoint: mid(at(1, 3), at(1, 4)),
  entryBearing: null,
  bridgePoint: at(1, 4),
  status: "validated",
  lastVerifiedAt: null,
  notes: null,
  updatedAt: NOW.toISOString(),
  ...over,
});

describe("comparação de acessos", () => {
  const { index } = gridGraph({ rows: 4, cols: 6 });
  const origin = mid(at(0, 0), at(0, 1));

  it("oculta acessos não validados por padrão e do outro sentido", () => {
    const r = compareAccesses(index, {
      origin,
      direction: "to_brazil",
      accesses: [
        access({ id: "v" }),
        access({ id: "p", status: "pending_validation" }),
        access({ id: "d", status: "disabled" }),
        access({ id: "py", direction: "to_paraguay" }),
      ],
      observations: new Map(),
      constraints: empty(),
      now: NOW,
    });
    expect(r.evaluations.map((e) => e.access.id)).toEqual(["v"]);
    const withPending = compareAccesses(index, {
      origin,
      direction: "to_brazil",
      accesses: [access({ id: "v" }), access({ id: "p", status: "pending_validation" })],
      observations: new Map(),
      constraints: empty(),
      now: NOW,
      includeUnvalidated: true,
    });
    expect(withPending.evaluations).toHaveLength(2);
  });

  it("sem dados de fila: total parcial, base drive_only, tempos marcados como estimado/indisponível", () => {
    const r = compareAccesses(index, {
      origin,
      direction: "to_brazil",
      accesses: [access({ id: "near", entryPoint: mid(at(0, 2), at(0, 3)) }), access({ id: "far" })],
      observations: new Map(),
      constraints: empty(),
      now: NOW,
    });
    expect(r.basis).toBe("drive_only");
    expect(r.evaluations[0]!.access.id).toBe("near");
    const e = r.evaluations[0]!;
    expect(e.driveTime.quality).toBe("estimated");
    expect(e.queueWaitMinutes.quality).toBe("unavailable");
    expect(e.crossingMinutes.quality).toBe("unavailable");
    expect(e.totalIsPartial).toBe(true);
    expect(r.discardedUnsafe).toBe(0);
  });

  it("com dados completos e recentes ordena pelo tempo total (fila pesa mais que distância)", () => {
    const obs = (id: string, wait: number): QueueObservation => ({
      accessId: id,
      queueEnd: null,
      queueEndBearing: null,
      lengthM: null,
      waitMinutes: wait,
      crossingMinutes: 10,
      quality: "real",
      source: "verificação em campo",
      observedAt: new Date(NOW.getTime() - 5 * 60_000).toISOString(),
    });
    const r = compareAccesses(index, {
      origin,
      direction: "to_brazil",
      accesses: [access({ id: "near", entryPoint: mid(at(0, 2), at(0, 3)) }), access({ id: "far" })],
      observations: new Map([
        ["near", obs("near", 60)],
        ["far", obs("far", 5)],
      ]),
      constraints: empty(),
      now: NOW,
    });
    expect(r.basis).toBe("total");
    expect(r.evaluations[0]!.access.id).toBe("far");
  });

  it("observação antiga vira indisponível", () => {
    const q = queueValues(
      {
        accessId: "a",
        queueEnd: null,
        queueEndBearing: null,
        lengthM: 800,
        waitMinutes: 20,
        crossingMinutes: null,
        quality: "real",
        source: "campo",
        observedAt: new Date(NOW.getTime() - 2 * 3600_000).toISOString(),
      },
      NOW,
    );
    expect(q.waitMinutes.quality).toBe("unavailable");
    expect(q.lengthM.value).toBeNull();
  });

  it("final da fila recente vira o destino da rota", () => {
    const r = compareAccesses(index, {
      origin,
      direction: "to_brazil",
      accesses: [access({ id: "a" })],
      observations: new Map([
        [
          "a",
          {
            accessId: "a",
            queueEnd: mid(at(1, 1), at(1, 2)),
            queueEndBearing: 90,
            lengthM: 200,
            waitMinutes: null,
            crossingMinutes: null,
            quality: "real",
            source: "campo",
            observedAt: NOW.toISOString(),
          },
        ],
      ]),
      constraints: empty(),
      now: NOW,
    });
    expect(r.evaluations[0]!.target).toBe("queue_end");
  });
});

describe("importação OSM", () => {
  it("converte Overpass JSON, filtra vias não carroçáveis e lê restrições", () => {
    const input = overpassToGraphInput({
      elements: [
        { type: "node", id: 1, lon: -54.61, lat: -25.51 },
        { type: "node", id: 2, lon: -54.609, lat: -25.51 },
        { type: "node", id: 3, lon: -54.608, lat: -25.51 },
        { type: "node", id: 4, lon: -54.609, lat: -25.509 },
        { type: "way", id: 10, nodes: [1, 2, 3], tags: { highway: "primary", name: "Av. Teste", oneway: "yes" } },
        { type: "way", id: 11, nodes: [2, 4], tags: { highway: "residential" } },
        { type: "way", id: 12, nodes: [1, 4], tags: { highway: "footway" } },
        { type: "way", id: 13, nodes: [3, 4], tags: { highway: "service", service: "parking_aisle" } },
        {
          type: "relation",
          id: 99,
          tags: { type: "restriction", restriction: "no_left_turn" },
          members: [
            { type: "way", ref: 10, role: "from" },
            { type: "node", ref: 2, role: "via" },
            { type: "way", ref: 11, role: "to" },
          ],
        },
      ],
    });
    expect(input.ways.map((w) => w.id)).toEqual(["10", "11"]);
    expect(input.turnRestrictions).toHaveLength(1);
    const g = buildGraph(input);
    // Av. Teste dividida no nó 2 (mão única → 2 arestas); via 11 dupla → 2 arestas.
    expect(g.edges).toHaveLength(4);
    expect(g.permanentBannedTurns.size).toBe(1);
  });
});

describe("relatos colaborativos", () => {
  it("confiança cresce com confirmações e cai com contestações", () => {
    expect(reportConfidence(0, 0)).toBe("low");
    expect(reportConfidence(2, 0)).toBe("medium");
    expect(reportConfidence(5, 0)).toBe("high");
    expect(reportConfidence(1, 2)).toBe("none");
  });
  it("expiração por tipo, estendida por confirmações até 3x", () => {
    const t0 = new Date("2026-12-18T12:00:00Z");
    expect(reportExpiresAt("congestion", t0).toISOString()).toBe("2026-12-18T12:30:00.000Z");
    expect(reportExpiresAt("congestion", t0, 10).toISOString()).toBe("2026-12-18T13:30:00.000Z");
  });
});
