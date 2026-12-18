import { z } from "zod";
import { ApiError, api, audit, json, readJson, requireRole } from "@/server/http";
import { assertStreamAllowed, cameraPatchSchema, mapCameraDbError, mergeCameraInput } from "@/server/admin-cameras";
import { deleteCamera, getCamera, recentCameraObservations, updateCamera } from "@/server/repos/cameras";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

async function loadCamera(ctx: Ctx) {
  const { id } = await ctx.params;
  const cam = z.uuid().safeParse(id).success ? await getCamera(id) : null;
  if (!cam) throw new ApiError(404, "not_found", "Câmera não encontrada");
  return cam;
}

export const GET = api<Ctx>("admin.cameras.get", async (req, ctx) => {
  await requireRole(req);
  const cam = await loadCamera(ctx);
  return json({ camera: cam, observations: await recentCameraObservations(cam.id) });
});

export const PATCH = api<Ctx>("admin.cameras.update", async (req, ctx) => {
  const s = await requireRole(req);
  const before = await loadCamera(ctx);
  const patch = cameraPatchSchema.parse(await readJson(req));
  const input = mergeCameraInput(before, patch);
  assertStreamAllowed(before.authorizationStatus, input.streamUrl);
  const after = await updateCamera(before.id, input).catch(mapCameraDbError);
  if (!after) throw new ApiError(404, "not_found", "Câmera não encontrada");
  await audit(s.sub, "update", "camera", before.id, {
    changed: Object.keys(patch),
    disabled: before.enabled && !after.enabled,
  });
  return json({ camera: after });
});

export const DELETE = api<Ctx>("admin.cameras.delete", async (req, ctx) => {
  const s = await requireRole(req, ["admin"]);
  const cam = await loadCamera(ctx);
  await deleteCamera(cam.id);
  await audit(s.sub, "delete", "camera", cam.id, { slug: cam.slug, name: cam.name });
  return json({ ok: true });
});
