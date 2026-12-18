import { canEnableCamera } from "@fronteira/core";
import { z } from "zod";
import { ApiError, api, audit, json, readJson, requireRole } from "@/server/http";
import { getCamera, setCameraEnabled } from "@/server/repos/cameras";

export const dynamic = "force-dynamic";

/** Liga/desliga a análise. Ligar exige papel admin e fonte autorizada, com stream e configuração. */
export const POST = api<{ params: Promise<{ id: string }> }>("admin.cameras.enabled", async (req, ctx) => {
  const s = await requireRole(req);
  const { enabled } = z.object({ enabled: z.boolean() }).strict().parse(await readJson(req, 1_000));
  if (enabled && s.role !== "admin") throw new ApiError(403, "forbidden", "Somente admin habilita câmeras");
  const { id } = await ctx.params;
  const cam = z.uuid().safeParse(id).success ? await getCamera(id) : null;
  if (!cam) throw new ApiError(404, "not_found", "Câmera não encontrada");
  if (enabled) {
    const check = canEnableCamera(cam);
    if (!cam.dataSourceId) {
      check.ok = false;
      check.reasons.push("Vincule a fonte de dados (chave do serviço de visão) que vai analisar esta câmera.");
    }
    if (!check.ok) throw new ApiError(409, "camera_cannot_be_enabled", "A câmera não pode ser habilitada", { reasons: check.reasons });
  }
  const after = await setCameraEnabled(id, enabled);
  await audit(s.sub, enabled ? "enable" : "disable", "camera", id, { slug: cam.slug });
  return json({ camera: after });
});
