import { confidenceLevel } from "./cameras";
import { z } from "zod";
import type { LngLat } from "./geo";
import { isValidLngLat } from "./geo";
import { unavailable, withFreshness, type QualifiedValue } from "./quality";
import { checkOperationCoordinate } from "./region";
import type { Route } from "./router";

/** Sentido da travessia. */
export const CROSSING_DIRECTIONS = ["to_brazil", "to_paraguay"] as const;
export type CrossingDirection = (typeof CROSSING_DIRECTIONS)[number];

/**
 * Status de validação de um acesso. Apenas `validated` é oferecido como rota
 * operacional ao usuário final. `pending_validation` só aparece em modo de
 * validação (flag de ambiente) e com aviso explícito.
 */
export const ACCESS_STATUSES = ["validated", "pending_validation", "disabled"] as const;
export type AccessStatus = (typeof ACCESS_STATUSES)[number];

export interface AccessPoint {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  direction: CrossingDirection;
  /** Ponto de entrada do acesso (onde o motorista entra na via que leva à ponte). */
  entryPoint: LngLat;
  /** Rumo esperado ao chegar no ponto de entrada (graus). null = qualquer. */
  entryBearing: number | null;
  /** Ponto final do trajeto (cabeceira da ponte / aduana). */
  bridgePoint: LngLat;
  status: AccessStatus;
  lastVerifiedAt: string | null;
  notes: string | null;
  updatedAt: string;
}

const pt = z
  .tuple([z.number(), z.number()])
  .refine((p) => isValidLngLat(p) && checkOperationCoordinate(p).ok, "Coordenada fora da área de operação");

export const accessPointInputSchema = z.object({
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]{3,60}$/, "Use letras minúsculas, números e hífen"),
  name: z.string().trim().min(3).max(120),
  description: z.string().trim().max(1000).nullish().transform((v) => v || null),
  direction: z.enum(CROSSING_DIRECTIONS),
  entryPoint: pt,
  entryBearing: z.number().min(0).lt(360).nullish().transform((v) => v ?? null),
  bridgePoint: pt,
  status: z.enum(ACCESS_STATUSES).default("pending_validation"),
  lastVerifiedAt: z.iso.datetime({ offset: true }).nullish().transform((v) => v ?? null),
  notes: z.string().trim().max(1000).nullish().transform((v) => v || null),
});
export type AccessPointInput = z.output<typeof accessPointInputSchema>;

/** Observação de fila (manual, câmera ou colaborativa no futuro). */
export interface QueueObservation {
  accessId: string;
  /** Final da fila observado, se conhecido. */
  queueEnd: LngLat | null;
  /** Rumo do tráfego no final da fila (para chegar por trás, no sentido correto). */
  queueEndBearing: number | null;
  lengthM: number | null;
  waitMinutes: number | null;
  crossingMinutes: number | null;
  quality: "real" | "estimated" | "simulated";
  source: string;
  observedAt: string;
  /** Confiança numérica (0..1) informada pela fonte, quando houver (ex.: câmera). */
  confidence?: number | null;
}

export const queueObservationInputSchema = z
  .object({
    queueEnd: pt.nullish().transform((v) => v ?? null),
    queueEndBearing: z.number().min(0).lt(360).nullish().transform((v) => v ?? null),
    lengthM: z.number().min(0).max(20_000).nullish().transform((v) => v ?? null),
    waitMinutes: z.number().min(0).max(24 * 60).nullish().transform((v) => v ?? null),
    crossingMinutes: z.number().min(0).max(24 * 60).nullish().transform((v) => v ?? null),
    quality: z.enum(["real", "estimated", "simulated"]),
    source: z.string().trim().min(2).max(200),
    observedAt: z.iso.datetime({ offset: true }),
  })
  .refine(
    (o) => o.queueEnd || o.lengthM !== null || o.waitMinutes !== null || o.crossingMinutes !== null,
    "Informe ao menos um dado observado",
  );
export type QueueObservationInput = z.output<typeof queueObservationInputSchema>;

/** Validade de uma observação de fila antes de virar "indisponível". */
export const QUEUE_OBSERVATION_MAX_AGE_MS = 30 * 60_000;

export interface AccessEvaluation {
  access: Pick<AccessPoint, "id" | "slug" | "name" | "direction" | "status" | "lastVerifiedAt">;
  available: boolean;
  unavailableReason: "no_route" | "origin_not_on_network" | "destination_not_on_network" | null;
  /** Destino efetivo da rota: final da fila (se conhecido e recente) ou ponto de entrada. */
  target: "queue_end" | "access_entry";
  route: Route | null;
  alternatives: Route[];
  driveTime: QualifiedValue<number>;
  distanceM: number | null;
  queueLengthM: QualifiedValue<number>;
  queueWaitMinutes: QualifiedValue<number>;
  crossingMinutes: QualifiedValue<number>;
  totalMinutes: number | null;
  /** true se algum componente do tempo total está indisponível. */
  totalIsPartial: boolean;
}

export function queueValues(obs: QueueObservation | null, now: Date) {
  const q = <T>(v: T | null): QualifiedValue<T> =>
    !obs || v === null
      ? unavailable<T>()
      : withFreshness(
          {
            value: v,
            quality: obs.quality,
            confidence:
              obs.quality !== "simulated" && typeof obs.confidence === "number"
                ? confidenceLevel(obs.confidence)
                : obs.quality === "real"
                  ? "high"
                  : obs.quality === "estimated"
                    ? "medium"
                    : "low",
            updatedAt: obs.observedAt,
            source: obs.source,
          },
          now,
          QUEUE_OBSERVATION_MAX_AGE_MS,
        );
  return {
    lengthM: q(obs?.lengthM ?? null),
    waitMinutes: q(obs?.waitMinutes ?? null),
    crossingMinutes: q(obs?.crossingMinutes ?? null),
    queueEnd: q(obs?.queueEnd ?? null),
  };
}

/**
 * Ordena acessos pelo tempo total. Regra de transparência:
 * - se TODOS os acessos disponíveis têm tempo total completo, ordena por ele (`basis = total`);
 * - caso contrário, ordena só pelo tempo de deslocamento (`basis = drive_only`),
 *   pois comparar totais parciais com completos seria enganoso.
 */
export function rankAccesses(evals: AccessEvaluation[]): {
  ranked: AccessEvaluation[];
  basis: "total" | "drive_only" | "none";
} {
  const avail = evals.filter((e) => e.available && e.route);
  const rest = evals.filter((e) => !(e.available && e.route));
  if (avail.length === 0) return { ranked: rest, basis: "none" };
  const complete = avail.every((e) => !e.totalIsPartial && e.totalMinutes !== null);
  const key = (e: AccessEvaluation) => (complete ? e.totalMinutes! : e.driveTime.value ?? Infinity);
  return { ranked: [...avail.sort((a, b) => key(a) - key(b)), ...rest], basis: complete ? "total" : "drive_only" };
}
