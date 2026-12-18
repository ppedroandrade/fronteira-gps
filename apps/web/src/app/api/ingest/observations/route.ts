import { queueObservationInputSchema } from "@fronteira/core";
import { z } from "zod";
import { hashApiKey } from "@/server/auth";
import { ApiError, api, json, readJson } from "@/server/http";
import { getAccess, addObservation } from "@/server/repos/accesses";
import { addTrafficCondition, findDataSourceByKeyHash } from "@/server/repos/misc";

export const dynamic = "force-dynamic";

const lngLat = z.tuple([z.number(), z.number()]);
const schema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("queue"), accessId: z.uuid(), observation: queueObservationInputSchema }),
  z.object({
    kind: z.literal("segment"),
    geometry: z.array(lngLat).min(2).max(500),
    level: z.enum(["fluid", "moderate", "heavy", "congested", "blocked"]),
    avgSpeedKmh: z.number().min(0).max(200).nullable().default(null),
    quality: z.enum(["real", "estimated", "simulated"]),
    observedAt: z.iso.datetime({ offset: true }),
    ttlMinutes: z.number().int().min(1).max(120).default(10),
  }),
]);

/**
 * Ingestão para fontes autorizadas (futuro serviço de visão computacional,
 * parceiros). Autenticação: `Authorization: Bearer <chave da fonte>`.
 */
export const POST = api("ingest.observations", async (req) => {
  const auth = req.headers.get("authorization") ?? "";
  const key = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  const source = key ? await findDataSourceByKeyHash(hashApiKey(key)) : null;
  if (!source) throw new ApiError(401, "unauthorized", "Fonte de dados não autorizada");
  const body = schema.parse(await readJson(req, 100_000));
  if (body.kind === "queue") {
    if (!(await getAccess(body.accessId))) throw new ApiError(404, "not_found", "Acesso não encontrado");
    await addObservation(body.accessId, body.observation, { dataSourceId: source.id });
  } else {
    const observed = new Date(body.observedAt);
    await addTrafficCondition(
      {
        geometry: body.geometry,
        level: body.level,
        avgSpeedKmh: body.avgSpeedKmh,
        quality: body.quality,
        source: source.name,
        observedAt: body.observedAt,
        expiresAt: new Date(observed.getTime() + body.ttlMinutes * 60_000).toISOString(),
      },
      source.id,
    );
  }
  return json({ ok: true }, { status: 202 });
});
