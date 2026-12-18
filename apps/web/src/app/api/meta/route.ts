import { MAP_DEFAULT_CENTER, MAP_DEFAULT_ZOOM, OPERATION_BBOX } from "@fronteira/core";
import { env } from "@/server/env";
import { api, json } from "@/server/http";
import { getGraph } from "@/server/routing-service";

export const dynamic = "force-dynamic";

export const GET = api("meta", async () => {
  const graph = await getGraph();
  return json({
    bbox: OPERATION_BBOX,
    center: MAP_DEFAULT_CENTER,
    zoom: MAP_DEFAULT_ZOOM,
    graph: graph
      ? { available: true, kind: graph.kind, source: graph.graph.meta.source, loadedAt: graph.loadedAt }
      : { available: false },
    showUnvalidatedAccesses: env().SHOW_UNVALIDATED_ACCESSES,
    realtimeTraffic: "unavailable",
  });
});
