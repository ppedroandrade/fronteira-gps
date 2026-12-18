import { z } from "zod";
import { isValidLngLat } from "./geo";
import { checkOperationCoordinate } from "./region";
import type { Confidence } from "./quality";

/**
 * Relatos colaborativos. Princípios:
 * - São SEMPRE exibidos como "não verificados" até moderação.
 * - Nunca alteram o roteamento automaticamente: um moderador pode promovê-los
 *   a restrição (com fonte "user_report") após conferência.
 * - Expiram sozinhos conforme o tipo.
 * - Não guardam identidade: apenas um hash diário e salgado do cliente para
 *   limitar abuso e contar confirmações distintas.
 */
export const REPORT_TYPES = [
  "accident",
  "road_blocked",
  "cones",
  "traffic_change",
  "enforcement",
  "congestion",
] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

/** Tempo de vida padrão por tipo (minutos). */
export const REPORT_TTL_MINUTES: Record<ReportType, number> = {
  accident: 60,
  road_blocked: 180,
  cones: 240,
  traffic_change: 24 * 60,
  enforcement: 60,
  congestion: 30,
};

export const REPORT_STATUSES = ["open", "confirmed", "dismissed", "promoted", "expired"] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const reportInputSchema = z.object({
  type: z.enum(REPORT_TYPES),
  location: z
    .tuple([z.number(), z.number()])
    .refine((p) => isValidLngLat(p) && checkOperationCoordinate(p).ok, "Local fora da área de operação"),
  note: z
    .string()
    .trim()
    .max(280)
    .nullish()
    .transform((v) => v || null),
});
export type ReportInput = z.output<typeof reportInputSchema>;

/** Confiança a partir de confirmações distintas e contestações. */
export function reportConfidence(confirmations: number, disputes: number): Confidence {
  const score = confirmations - disputes * 1.5;
  if (score >= 4) return "high";
  if (score >= 2) return "medium";
  if (score >= 0) return "low";
  return "none";
}

export function reportExpiresAt(type: ReportType, createdAt: Date, confirmations = 0): Date {
  // Cada confirmação estende a vida útil em 50% do TTL, até 3x.
  const ttl = REPORT_TTL_MINUTES[type] * Math.min(3, 1 + confirmations * 0.5);
  return new Date(createdAt.getTime() + ttl * 60_000);
}
