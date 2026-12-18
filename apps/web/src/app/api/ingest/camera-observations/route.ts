import { cameraObservationSchema, toQueueObservation } from "@fronteira/core";
import { ApiError, api, json, readJson } from "@/server/http";
import { requireDataSource } from "@/server/ingest-auth";
import { rateLimit } from "@/server/rate-limit";
import { getCamera, recordCameraObservation } from "@/server/repos/cameras";

export const dynamic = "force-dynamic";

/**
 * Recebe métricas agregadas de uma janela de análise (contagens, veículos parados,
 * fila estimada). Nunca imagens, rostos ou placas.
 */
export const POST = api("ingest.camera_observations", async (req) => {
  const source = await requireDataSource(req);
  if (!rateLimit(`ingest-cam:${source.id}`, 600, 60 * 60_000)) {
    throw new ApiError(429, "rate_limited", "Muitas observações; aumente a janela de análise");
  }
  const obs = cameraObservationSchema.parse(await readJson(req, 20_000));
  const cam = await getCamera(obs.cameraId);
  if (!cam || cam.dataSourceId !== source.id) {
    throw new ApiError(403, "camera_not_allowed", "Câmera não vinculada a esta fonte");
  }
  if (!cam.enabled || cam.authorizationStatus !== "authorized") {
    throw new ApiError(403, "camera_not_enabled", "Câmera sem autorização ativa ou desabilitada");
  }
  const queue = toQueueObservation(obs, { slug: cam.slug, accessId: cam.accessId });
  const saved = await recordCameraObservation(
    cam,
    obs,
    source.id,
    queue && {
      accessId: queue.accessId,
      lengthM: queue.lengthM,
      source: queue.source,
      observedAt: queue.observedAt,
      confidence: queue.confidence,
    },
  );
  return json({ ok: true, id: saved.id, queueObservationDerived: saved.queueObservationId !== null }, { status: 202 });
});
