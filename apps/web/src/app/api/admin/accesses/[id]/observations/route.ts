import { queueObservationInputSchema } from "@fronteira/core";
import { z } from "zod";
import { ApiError, api, audit, json, readJson, requireRole } from "@/server/http";
import { addObservation, getAccess } from "@/server/repos/accesses";

export const dynamic = "force-dynamic";

/** Registro manual de fila/travessia (ex.: verificação em campo). */
export const POST = api<{ params: Promise<{ id: string }> }>("admin.accesses.observe", async (req, ctx) => {
  const s = await requireRole(req);
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success || !(await getAccess(id))) throw new ApiError(404, "not_found", "Acesso não encontrado");
  const o = queueObservationInputSchema.parse(await readJson(req, 4_000));
  await addObservation(id, o, { adminId: s.sub });
  await audit(s.sub, "observe", "access_point", id, o);
  return json({ ok: true }, { status: 201 });
});
