import {
  queueValues,
  rankAccesses,
  type AccessEvaluation,
  type AccessPoint,
  type CrossingDirection,
  type QueueObservation,
} from "./access";
import type { LngLat } from "./geo";
import type { EdgeGridIndex } from "./graph";
import type { RoutingConstraints } from "./matching";
import { routeWithAlternatives, validateRoute, type Route } from "./router";

export interface CompareInput {
  origin: LngLat;
  direction: CrossingDirection;
  accesses: AccessPoint[];
  observations: Map<string, QueueObservation>;
  constraints: RoutingConstraints;
  now: Date;
  includeUnvalidated?: boolean;
  originBearing?: number;
}

export interface CompareResult {
  evaluations: AccessEvaluation[];
  basis: "total" | "drive_only" | "none";
  /** Rotas descartadas pela validação de segurança (deve ser 0; > 0 indica bug). */
  discardedUnsafe: number;
}

export function compareAccesses(index: EdgeGridIndex, input: CompareInput): CompareResult {
  const graph = index.graphRef;
  let discardedUnsafe = 0;
  const evaluations: AccessEvaluation[] = [];
  const eligible = input.accesses.filter(
    (a) =>
      a.direction === input.direction &&
      (a.status === "validated" || (input.includeUnvalidated && a.status === "pending_validation")),
  );

  for (const access of eligible) {
    const q = queueValues(input.observations.get(access.id) ?? null, input.now);
    const obs = input.observations.get(access.id) ?? null;
    const useQueueEnd = q.queueEnd.value !== null;
    const dest = useQueueEnd ? q.queueEnd.value! : access.entryPoint;
    const destBearing = useQueueEnd ? (obs?.queueEndBearing ?? undefined) : (access.entryBearing ?? undefined);

    const res = routeWithAlternatives(index, input.origin, dest, {
      constraints: input.constraints,
      destinationBearing: destBearing,
      originBearing: input.originBearing,
    });

    const safe = (r: Route) => {
      const ok = validateRoute(graph, r, input.constraints).length === 0;
      if (!ok) discardedUnsafe++;
      return ok;
    };
    const routes = res.ok ? res.routes.filter(safe) : [];
    const best = routes[0] ?? null;
    const driveMin = best ? best.durationS / 60 : null;
    const parts = [driveMin, q.waitMinutes.value, q.crossingMinutes.value];
    const partial = parts.some((p) => p === null);

    evaluations.push({
      access: {
        id: access.id,
        slug: access.slug,
        name: access.name,
        direction: access.direction,
        status: access.status,
        lastVerifiedAt: access.lastVerifiedAt,
      },
      available: best !== null,
      unavailableReason: best ? null : res.ok ? "no_route" : res.error,
      target: useQueueEnd ? "queue_end" : "access_entry",
      route: best,
      alternatives: routes.slice(1),
      driveTime:
        driveMin === null
          ? { value: null, quality: "unavailable", confidence: "none", updatedAt: null, source: null }
          : {
              value: driveMin,
              quality: "estimated",
              // Sem trânsito em tempo real: velocidade típica da via.
              confidence: "low",
              updatedAt: input.now.toISOString(),
              source: "grafo viário (OSM) + velocidades típicas por tipo de via",
            },
      distanceM: best ? best.distanceM : null,
      queueLengthM: q.lengthM,
      queueWaitMinutes: q.waitMinutes,
      crossingMinutes: q.crossingMinutes,
      totalMinutes: partial ? (driveMin ?? null) : parts.reduce<number>((a, b) => a + (b ?? 0), 0),
      totalIsPartial: partial,
    });
  }

  const { ranked, basis } = rankAccesses(evaluations);
  return { evaluations: ranked, basis, discardedUnsafe };
}
