import { z } from "zod";
import { withMatchInfo } from "@/server/admin-restrictions";
import { ApiError, api, audit, json, requireRole } from "@/server/http";
import { markRestrictionVerified } from "@/server/repos/restrictions";
import { invalidateRestrictions } from "@/server/routing-service";

export const dynamic = "force-dynamic";

/** Registra "verificado agora" (data da última verificação). */
export const POST = api<{ params: Promise<{ id: string }> }>("admin.restrictions.verify", async (req, ctx) => {
  const s = await requireRole(req);
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) throw new ApiError(404, "not_found", "Restrição não encontrada");
  const r = await markRestrictionVerified(id, s.sub);
  if (!r) throw new ApiError(404, "not_found", "Restrição não encontrada");
  await audit(s.sub, "verify", "restriction", id);
  invalidateRestrictions();
  return json({ restriction: await withMatchInfo(r) });
});
