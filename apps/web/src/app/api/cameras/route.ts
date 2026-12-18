import { api, json } from "@/server/http";
import { listPublicCameras } from "@/server/repos/cameras";

export const dynamic = "force-dynamic";

/** Câmeras habilitadas (autorizadas) e suas métricas agregadas. Nunca expõe o endereço do stream. */
export const GET = api("cameras", async () => json({ cameras: await listPublicCameras() }));
