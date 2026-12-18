import { z } from "zod";
import { ApiError, api, audit, json, readJson, requireRole } from "@/server/http";
import { cameraAuthorizationSchema } from "@/server/admin-cameras";
import { getCamera, setCameraAuthorization } from "@/server/repos/cameras";

export const dynamic = "force-dynamic";

/**
 * Registra a situação da autorização do dono da câmera (somente admin).
 * Negar ou revogar desabilita a análise e apaga o endereço do stream.
 */
export const POST = api<{ params: Promise<{ id: string }> }>("admin.cameras.authorization", async (req, ctx) => {
  const s = await requireRole(req, ["admin"]);
  const { id } = await ctx.params;
  const before = z.uuid().safeParse(id).success ? await getCamera(id) : null;
  if (!before) throw new ApiError(404, "not_found", "Câmera não encontrada");
  const body = cameraAuthorizationSchema.parse(await readJson(req, 10_000));
  if (body.status === "authorized" && !body.ref) {
    throw new ApiError(422, "authorization_ref_required", "Informe a referência da autorização (documento ou e-mail do dono).");
  }
  const after = await setCameraAuthorization(id, body, s.sub);
  await audit(s.sub, "set_authorization", "camera", id, {
    from: before.authorizationStatus,
    to: body.status,
    ref: body.ref,
    notes: body.notes,
    disabled: before.enabled && !after!.enabled,
  });
  return json({ camera: after });
});
