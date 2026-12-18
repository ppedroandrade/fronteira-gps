import { query } from "@/server/db";
import { api, json } from "@/server/http";
import { getGraph } from "@/server/routing-service";

export const dynamic = "force-dynamic";

/** Saúde do serviço: banco e malha viária. 200 = pronto; 503 = degradado. */
export const GET = api("health", async () => {
  let db = false;
  try {
    await query("SELECT 1");
    db = true;
  } catch {
    db = false;
  }
  const graph = await getGraph();
  const body = {
    status: db ? (graph ? "ok" : "degraded") : "down",
    db,
    graph: graph
      ? { loaded: true, kind: graph.kind, nodes: graph.graph.nodes.length, edges: graph.graph.edges.length }
      : { loaded: false },
    time: new Date().toISOString(),
  };
  return json(body, { status: db ? 200 : 503 });
});
