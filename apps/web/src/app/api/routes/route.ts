import { CROSSING_DIRECTIONS, OPERATION_BBOX, checkOperationCoordinate } from "@fronteira/core";
import { z } from "zod";
import { ApiError, api, clientIp, json, readJson } from "@/server/http";
import { rateLimit } from "@/server/rate-limit";
import { planRoutes } from "@/server/routing-service";

export const dynamic = "force-dynamic";

const schema = z.object({
  origin: z.tuple([z.number(), z.number()]),
  direction: z.enum(CROSSING_DIRECTIONS),
  heading: z.number().min(0).lt(360).optional(),
  at: z.iso.datetime({ offset: true }).optional(),
});

/**
 * Calcula rotas legais da origem até cada acesso do sentido escolhido.
 * A localização recebida é usada apenas para o cálculo e não é armazenada.
 */
export const POST = api("routes", async (req) => {
  if (!rateLimit(`routes:${clientIp(req)}`, 60, 60_000)) {
    throw new ApiError(429, "rate_limited", "Muitas requisições. Tente novamente em instantes.");
  }
  const body = schema.parse(await readJson(req, 4_000));
  const check = checkOperationCoordinate(body.origin);
  if (!check.ok) {
    throw new ApiError(
      422,
      check.reason,
      check.reason === "outside_operation_area"
        ? "Sua localização está fora da área atendida (Ciudad del Este, Foz do Iguaçu e Ponte da Amizade)."
        : "Coordenada inválida.",
      { bbox: OPERATION_BBOX },
    );
  }
  const plan = await planRoutes({
    origin: body.origin,
    direction: body.direction,
    at: body.at ? new Date(body.at) : new Date(),
    heading: body.heading,
  });
  return json(plan);
});
