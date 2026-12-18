import { api, audit, json, readJson, requireRole } from "@/server/http";
import { assertStreamAllowed, cameraCreateSchema, mapCameraDbError, mergeCameraInput } from "@/server/admin-cameras";
import { createCamera, listAdminCameras } from "@/server/repos/cameras";

export const dynamic = "force-dynamic";

export const GET = api("admin.cameras.list", async (req) => {
  await requireRole(req);
  return json({ cameras: await listAdminCameras() });
});

/** Cadastra uma fonte de câmera. Sempre nasce pendente de autorização e desabilitada. */
export const POST = api("admin.cameras.create", async (req) => {
  const s = await requireRole(req);
  const input = mergeCameraInput(null, cameraCreateSchema.parse(await readJson(req)));
  assertStreamAllowed("pending_authorization", input.streamUrl);
  const cam = await createCamera(input).catch(mapCameraDbError);
  await audit(s.sub, "create", "camera", cam.id, { ...input, streamUrl: undefined });
  return json({ camera: cam }, { status: 201 });
});
