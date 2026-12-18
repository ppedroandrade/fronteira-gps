import { api, json } from "@/server/http";
import { requireDataSource } from "@/server/ingest-auth";
import { camerasForSource } from "@/server/repos/cameras";

export const dynamic = "force-dynamic";

/**
 * Lista para o serviço de visão as câmeras que ESTA fonte pode analisar:
 * só habilitadas, com autorização do dono registrada e vinculadas à fonte.
 */
export const GET = api("ingest.cameras", async (req) => {
  const source = await requireDataSource(req);
  const rows = await camerasForSource(source.id);
  return json({
    cameras: rows.map((r) => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
      streamType: r.stream_type,
      streamUrl: r.stream_url,
      cameraKind: r.camera_kind,
      analysisConfig: r.analysis_config,
    })),
  });
});
