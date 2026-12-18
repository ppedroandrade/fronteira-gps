import { accessPointInputSchema } from "@fronteira/core";
import { z } from "zod";
import { ApiError, api, audit, json, readJson, requireRole } from "@/server/http";
import { getAccess, upsertAccess } from "@/server/repos/accesses";

export const dynamic = "force-dynamic";

/** Editar/validar acessos exige papel admin (afeta rotas operacionais). */
export const PUT = api<{ params: Promise<{ id: string }> }>("admin.accesses.update", async (req, ctx) => {
  const s = await requireRole(req, ["admin"]);
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) throw new ApiError(404, "not_found", "Acesso não encontrado");
  const input = accessPointInputSchema.parse(await readJson(req));
  const before = await getAccess(id);
  const a = await upsertAccess(input, id);
  if (!a) throw new ApiError(404, "not_found", "Acesso não encontrado");
  await audit(s.sub, before?.status !== a.status ? "set_status" : "update", "access_point", id, { before, after: a });
  return json({ access: a });
});
