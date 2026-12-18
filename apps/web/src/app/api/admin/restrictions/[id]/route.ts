import { restrictionInputSchema } from "@fronteira/core";
import { z } from "zod";
import { withMatchInfo } from "@/server/admin-restrictions";
import { ApiError, api, audit, json, readJson, requireRole } from "@/server/http";
import { deleteRestriction, getRestriction, updateRestriction } from "@/server/repos/restrictions";
import { invalidateRestrictions } from "@/server/routing-service";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

async function idOf(ctx: Ctx) {
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) throw new ApiError(404, "not_found", "Restrição não encontrada");
  return id;
}

export const GET = api<Ctx>("admin.restrictions.get", async (req, ctx) => {
  await requireRole(req);
  const r = await getRestriction(await idOf(ctx));
  if (!r) throw new ApiError(404, "not_found", "Restrição não encontrada");
  return json({ restriction: await withMatchInfo(r) });
});

export const PUT = api<Ctx>("admin.restrictions.update", async (req, ctx) => {
  const s = await requireRole(req);
  const id = await idOf(ctx);
  const input = restrictionInputSchema.parse(await readJson(req));
  const before = await getRestriction(id);
  const r = await updateRestriction(id, input, s.sub);
  if (!r) throw new ApiError(404, "not_found", "Restrição não encontrada");
  await audit(s.sub, "update", "restriction", id, { before, after: r });
  invalidateRestrictions();
  return json({ restriction: await withMatchInfo(r) });
});

/** Exclusão definitiva: somente papel admin. Prefira desativar. */
export const DELETE = api<Ctx>("admin.restrictions.delete", async (req, ctx) => {
  const s = await requireRole(req, ["admin"]);
  const id = await idOf(ctx);
  const before = await getRestriction(id);
  if (!(await deleteRestriction(id))) throw new ApiError(404, "not_found", "Restrição não encontrada");
  await audit(s.sub, "delete", "restriction", id, { before });
  invalidateRestrictions();
  return json({ ok: true });
});
