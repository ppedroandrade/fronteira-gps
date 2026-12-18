import { isRestrictionInEffect } from "@fronteira/core";
import { api, json } from "@/server/http";
import { activeRestrictions, getGraph, matchFor } from "@/server/routing-service";

export const dynamic = "force-dynamic";

/** Restrições ativas (publicadas) com indicação de vigência agora. */
export const GET = api("restrictions.public", async () => {
  const [list, lg] = await Promise.all([activeRestrictions(), getGraph()]);
  const now = new Date();
  return json({
    generatedAt: now.toISOString(),
    restrictions: list.map((r) => ({
      id: r.id,
      title: r.title,
      roadName: r.roadName,
      type: r.type,
      direction: r.direction,
      geometry: r.geometry,
      daysOfWeek: r.daysOfWeek,
      startTime: r.startTime,
      endTime: r.endTime,
      validUntil: r.validUntil,
      inEffectNow: isRestrictionInEffect(r, now),
      appliedToRouting: lg ? matchFor(lg, r).matched : null,
      sourceType: r.sourceType,
      lastVerifiedAt: r.lastVerifiedAt,
      updatedAt: r.updatedAt,
    })),
  });
});
