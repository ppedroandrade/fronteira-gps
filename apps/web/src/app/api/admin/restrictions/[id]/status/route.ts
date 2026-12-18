import { RESTRICTION_STATUSES } from "@fronteira/core";
import { z } from "zod";
import { withMatchInfo } from "@/server/admin-restrictions";
import { ApiError, api, audit, json, readJson, requireRole } from "@/server/http";
import { setRestrictionStatus } from "@/server/repos/restrictions";
import { invalidateRestrictions } from "@/server/routing-service";

export const dynamic = "force-dynamic";
const schema = z.object({ status: z.enum(RESTRICTION_STATUSES) });

export const POST = api<{ params: Promise<{ id: string }> }>("admin.restrictions.status", async (req, ctx) => {
  const s = await requireRole(req);
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) throw new ApiError(404, "not_found", "Restrição não encontrada");
  const { status } = schema.parse(await readJson(req, 200));
  const r = await setRestrictionStatus(id, status, s.sub);
  if (!r) throw new ApiError(404, "not_found", "Restrição não encontrada");
  await audit(s.sub, "set_status", "restriction", id, { status });
  invalidateRestrictions();
  return json({ restriction: await withMatchInfo(r) });
});
