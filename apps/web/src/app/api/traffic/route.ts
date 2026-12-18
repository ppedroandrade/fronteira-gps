import { api, json } from "@/server/http";
import { activeTraffic } from "@/server/repos/misc";

export const dynamic = "force-dynamic";

/** Condição de trânsito por trecho. Lista vazia = sem dado (exibir como indisponível). */
export const GET = api("traffic", async () => {
  const conditions = await activeTraffic();
  return json({ available: conditions.length > 0, conditions });
});
