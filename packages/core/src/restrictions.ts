import { z } from "zod";
import { isValidLngLat, lineLengthM, type LngLat } from "./geo";
import { checkOperationCoordinate } from "./region";

/**
 * Restrições locais de trânsito.
 *
 * - closure: trecho bloqueado (cones, agentes, obra). `direction` diz qual sentido
 *   está fechado em relação à ordem dos pontos desenhados: both | forward | backward.
 * - one_way: sentido único imposto localmente. O sentido PERMITIDO é o da ordem
 *   desenhada (forward); o oposto fica proibido. `direction` deve ser "forward".
 * - turn_ban: conversão proibida. Geometria com >= 3 pontos:
 *   [ponto na via de origem, ponto da interseção, ponto na via de destino].
 */
export const RESTRICTION_TYPES = ["closure", "one_way", "turn_ban"] as const;
export type RestrictionType = (typeof RESTRICTION_TYPES)[number];

export const RESTRICTION_DIRECTIONS = ["both", "forward", "backward"] as const;
export type RestrictionDirection = (typeof RESTRICTION_DIRECTIONS)[number];

export const RESTRICTION_STATUSES = ["active", "inactive", "pending_review"] as const;
export type RestrictionStatus = (typeof RESTRICTION_STATUSES)[number];

export const SOURCE_TYPES = [
  "field_verification",
  "official",
  "traffic_agent",
  "user_report",
  "camera",
  "other",
] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

/** 0 = domingo ... 6 = sábado. */
export type DayOfWeek = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface Restriction {
  id: string;
  title: string;
  description: string | null;
  /** Nome do trecho da via (ex.: "Av. Monseñor Rodríguez, entre X e Y"). */
  roadName: string | null;
  type: RestrictionType;
  /** LineString [lon, lat][] */
  geometry: LngLat[];
  direction: RestrictionDirection;
  /** Dias em que vale. Vazio = todos os dias. */
  daysOfWeek: DayOfWeek[];
  /** "HH:mm" local. null = dia inteiro. Janela pode cruzar a meia-noite. */
  startTime: string | null;
  endTime: string | null;
  validFrom: string | null;
  validUntil: string | null;
  timezone: string;
  status: RestrictionStatus;
  sourceType: SourceType;
  sourceDetail: string | null;
  lastVerifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

const hhmm = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Formato esperado HH:mm");

const lngLat = z
  .tuple([z.number(), z.number()])
  .refine((p) => isValidLngLat(p), "Coordenada inválida")
  .refine((p) => checkOperationCoordinate(p).ok, "Coordenada fora da área de operação");

export const restrictionInputSchema = z
  .object({
    title: z.string().trim().min(3).max(160),
    description: z.string().trim().max(2000).nullish().transform((v) => v || null),
    roadName: z.string().trim().max(200).nullish().transform((v) => v || null),
    type: z.enum(RESTRICTION_TYPES),
    geometry: z.array(lngLat).min(2).max(200),
    direction: z.enum(RESTRICTION_DIRECTIONS).default("both"),
    daysOfWeek: z
      .array(z.number().int().min(0).max(6))
      .max(7)
      .default([])
      .transform((d) => [...new Set(d)].sort() as DayOfWeek[]),
    startTime: hhmm.nullish().transform((v) => v ?? null),
    endTime: hhmm.nullish().transform((v) => v ?? null),
    validFrom: z.iso.datetime({ offset: true }).nullish().transform((v) => v ?? null),
    validUntil: z.iso.datetime({ offset: true }).nullish().transform((v) => v ?? null),
    timezone: z.string().default("America/Asuncion"),
    status: z.enum(RESTRICTION_STATUSES).default("pending_review"),
    sourceType: z.enum(SOURCE_TYPES),
    sourceDetail: z.string().trim().max(500).nullish().transform((v) => v || null),
    lastVerifiedAt: z.iso.datetime({ offset: true }).nullish().transform((v) => v ?? null),
  })
  .superRefine((r, ctx) => {
    if ((r.startTime === null) !== (r.endTime === null)) {
      ctx.addIssue({ code: "custom", path: ["endTime"], message: "Informe horário inicial e final juntos" });
    }
    if (r.startTime && r.endTime && r.startTime === r.endTime) {
      ctx.addIssue({ code: "custom", path: ["endTime"], message: "Horário final igual ao inicial" });
    }
    if (r.validFrom && r.validUntil && new Date(r.validFrom) >= new Date(r.validUntil)) {
      ctx.addIssue({ code: "custom", path: ["validUntil"], message: "Fim da validade deve ser após o início" });
    }
    if (r.type === "turn_ban" && r.geometry.length < 3) {
      ctx.addIssue({
        code: "custom",
        path: ["geometry"],
        message: "Conversão proibida exige 3 pontos: origem, interseção e destino",
      });
    }
    if (r.type === "one_way" && r.direction !== "forward") {
      ctx.addIssue({
        code: "custom",
        path: ["direction"],
        message: "Sentido único: desenhe no sentido permitido e use direction=forward",
      });
    }
    if (r.type !== "turn_ban" && lineLengthM(r.geometry) < 5) {
      ctx.addIssue({ code: "custom", path: ["geometry"], message: "Trecho muito curto (< 5 m)" });
    }
    if (!isValidTimeZone(r.timezone)) {
      ctx.addIssue({ code: "custom", path: ["timezone"], message: "Fuso horário inválido" });
    }
  });

export type RestrictionInput = z.output<typeof restrictionInputSchema>;

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

const WEEKDAY_INDEX: Record<string, DayOfWeek> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** Dia da semana e minutos desde a meia-noite no fuso informado. */
export function localClock(at: Date, timeZone: string): { day: DayOfWeek; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const day = WEEKDAY_INDEX[get("weekday")] ?? 0;
  const minutes = Number(get("hour")) * 60 + Number(get("minute"));
  return { day, minutes };
}

const toMinutes = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));

/**
 * A restrição está em vigor neste instante?
 * Regras: status active; dentro da validade; dia da semana; janela horária.
 * Janela que cruza a meia-noite (ex.: 22:00–06:00) pertence ao dia em que COMEÇA.
 */
export function isRestrictionInEffect(
  r: Pick<
    Restriction,
    "status" | "validFrom" | "validUntil" | "daysOfWeek" | "startTime" | "endTime" | "timezone"
  >,
  at: Date,
): boolean {
  if (r.status !== "active") return false;
  const t = at.getTime();
  if (r.validFrom && t < new Date(r.validFrom).getTime()) return false;
  if (r.validUntil && t >= new Date(r.validUntil).getTime()) return false;

  const { day, minutes } = localClock(at, r.timezone);
  const dayOk = (d: number) => r.daysOfWeek.length === 0 || r.daysOfWeek.includes(d as DayOfWeek);

  if (!r.startTime || !r.endTime) return dayOk(day);

  const start = toMinutes(r.startTime);
  const end = toMinutes(r.endTime);
  if (start < end) return dayOk(day) && minutes >= start && minutes < end;
  // Cruza a meia-noite.
  if (minutes >= start) return dayOk(day);
  if (minutes < end) return dayOk((day + 6) % 7);
  return false;
}
