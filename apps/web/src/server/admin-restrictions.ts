import { isRestrictionInEffect, type Restriction } from "@fronteira/core";
import { getGraph, matchFor, matchGeometry } from "./routing-service";

/** Restrição + situação de vigência e de associação à malha (para o painel). */
export async function withMatchInfo(r: Restriction, now = new Date()) {
  const lg = await getGraph();
  const m = lg ? matchFor(lg, r) : null;
  return {
    ...r,
    inEffectNow: isRestrictionInEffect(r, now),
    match: m
      ? {
          matched: m.matched,
          blockedEdges: m.blockedEdges.length,
          bannedTurns: m.bannedTurns.length,
          warnings: m.warnings,
          geometry: matchGeometry(lg!, m),
        }
      : null,
  };
}
