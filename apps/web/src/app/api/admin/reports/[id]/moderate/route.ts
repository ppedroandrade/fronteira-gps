import { z } from "zod";
import { ApiError, api, audit, json, readJson, requireRole } from "@/server/http";
import { moderateReport } from "@/server/repos/reports";

export const dynamic = "force-dynamic";
const schema = z.object({
  action: z.enum(["confirm", "dismiss", "promote"]),
  promotedRestrictionId: z.uuid().nullish(),
});

/**
 * Moderação. "promote" registra que o relato originou uma restrição criada no painel
 * (a restrição é criada pelo moderador, com conferência; nunca automaticamente).
 */
export const POST = api<{ params: Promise<{ id: string }> }>("admin.reports.moderate", async (req, ctx) => {
  const s = await requireRole(req);
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) throw new ApiError(404, "not_found", "Relato não encontrado");
  const { action, promotedRestrictionId } = schema.parse(await readJson(req, 500));
  const r = await moderateReport(id, action, s.sub, promotedRestrictionId ?? null);
  if (!r) throw new ApiError(404, "not_found", "Relato não encontrado");
  await audit(s.sub, `report_${action}`, "user_report", id, { promotedRestrictionId });
  return json({ report: r });
});
