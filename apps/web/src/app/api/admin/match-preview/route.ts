import { RESTRICTION_DIRECTIONS, RESTRICTION_TYPES, matchRestriction } from "@fronteira/core";
import { z } from "zod";
import { api, json, readJson, requireRole } from "@/server/http";
import { matchGeometry, requireGraph } from "@/server/routing-service";

export const dynamic = "force-dynamic";
const schema = z.object({
  type: z.enum(RESTRICTION_TYPES),
  direction: z.enum(RESTRICTION_DIRECTIONS),
  geometry: z.array(z.tuple([z.number(), z.number()])).min(2).max(200),
});

/** Pré-visualiza quais vias/conversões a geometria desenhada afetará. */
export const POST = api("admin.match-preview", async (req) => {
  await requireRole(req);
  const body = schema.parse(await readJson(req, 20_000));
  const lg = await requireGraph();
  const m = matchRestriction(lg.index, { id: "preview", ...body });
  return json({
    matched: m.matched,
    warnings: m.warnings,
    blockedEdges: m.blockedEdges.length,
    bannedTurns: m.bannedTurns.length,
    geometry: matchGeometry(lg, m),
    roadNames: [...new Set(m.blockedEdges.map((e) => lg.graph.edges[e]!.name).filter(Boolean))],
  });
});
