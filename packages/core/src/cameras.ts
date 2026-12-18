import { z } from "zod";
import type { QueueObservationInput } from "./access";

/**
 * Fontes de câmera. Regra do produto: só fonte com autorização por escrito do dono
 * pode ter stream cadastrado e ser analisada. Sem rostos, sem placas: o serviço de
 * visão só envia contagens e estimativas agregadas.
 */
export const CAMERA_AUTHORIZATION_STATUSES = ["pending_authorization", "authorized", "denied", "revoked"] as const;
export type CameraAuthorizationStatus = (typeof CAMERA_AUTHORIZATION_STATUSES)[number];
export const CAMERA_KINDS = ["fixed", "ptz", "rotating", "unknown"] as const;
/** `file` = vídeo local (testes ou clipe enviado pelo operador). */
export const CAMERA_STREAM_TYPES = ["hls", "rtsp", "mjpeg", "http_image", "youtube", "file", "unknown"] as const;

const norm = z.number().min(0).max(1);
const normPoint = z.tuple([norm, norm]);

/** Configuração da análise em coordenadas normalizadas da imagem (0..1, origem no canto superior esquerdo). */
export const cameraAnalysisConfigSchema = z.object({
  /** Linha virtual de contagem [A, B]. */
  countingLine: z.tuple([normPoint, normPoint]).refine(([a, b]) => a[0] !== b[0] || a[1] !== b[1], "Linha de contagem com pontos iguais"),
  /** Sentido de quem cruza a linha da esquerda para a direita do vetor A→B. */
  inDirection: z.enum(["to_brazil", "to_paraguay"]),
  /** Faixa da fila na imagem, do início (acesso) para trás. */
  queueLane: z.array(normPoint).min(2).max(50).optional(),
  /** Comprimento real (m) que a faixa da fila representa. */
  queueLaneLengthM: z.number().positive().max(10_000).optional(),
  /** Região de interesse (polígono) opcional. */
  roi: z.array(normPoint).min(3).max(50).optional(),
});
export type CameraAnalysisConfig = z.output<typeof cameraAnalysisConfigSchema>;

export interface CameraForEnable {
  authorizationStatus: CameraAuthorizationStatus;
  authorizationRef: string | null;
  streamUrl: string | null;
  analysisConfig: unknown;
}

/** Explica por que uma câmera pode ou não ser habilitada para análise. */
export function canEnableCamera(c: CameraForEnable): { ok: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (c.authorizationStatus !== "authorized") reasons.push("A fonte não tem autorização do dono registrada.");
  if (!c.authorizationRef?.trim()) reasons.push("Falta a referência da autorização (documento ou e-mail).");
  if (!c.streamUrl?.trim()) reasons.push("Falta o endereço do stream autorizado.");
  if (!c.analysisConfig) reasons.push("Falta a configuração da análise (linha de contagem).");
  else if (!cameraAnalysisConfigSchema.safeParse(c.analysisConfig).success)
    reasons.push("A configuração da análise é inválida.");
  return { ok: reasons.length === 0, reasons };
}

const count = z.number().int().min(0).max(100_000);

/** Corpo enviado pelo serviço de visão a cada janela de análise. */
export const cameraObservationSchema = z
  .object({
    cameraId: z.uuid(),
    windowStart: z.iso.datetime({ offset: true }),
    windowEnd: z.iso.datetime({ offset: true }),
    framesAnalyzed: count,
    vehiclesCounted: z.object({ to_brazil: count, to_paraguay: count }),
    vehiclesByClass: z
      .object({ car: count.default(0), motorcycle: count.default(0), bus: count.default(0), truck: count.default(0) })
      .default({ car: 0, motorcycle: 0, bus: 0, truck: 0 }),
    stoppedVehicles: count,
    queueLengthM: z.number().min(0).max(20_000).nullable(),
    queueOccupancy: norm.nullable(),
    confidence: norm,
    detector: z.enum(["yolo", "motion"]),
    frozen: z.boolean(),
    quality: z.enum(["estimated", "simulated"]),
  })
  .refine((o) => Date.parse(o.windowEnd) >= Date.parse(o.windowStart), "windowEnd antes de windowStart")
  .refine((o) => Date.parse(o.windowEnd) - Date.parse(o.windowStart) <= 60 * 60_000, "Janela maior que 1 hora");
export type CameraObservation = z.output<typeof cameraObservationSchema>;

/** Confiança mínima para uma estimativa de câmera virar observação de fila. */
export const CAMERA_MIN_CONFIDENCE_FOR_QUEUE = 0.5;

/**
 * Decide se a observação da câmera vira observação de fila do acesso.
 * Só deriva quando: câmera ligada a um acesso, comprimento de fila medido,
 * confiança suficiente, imagem não congelada e dado não simulado.
 */
export function toQueueObservation(
  obs: CameraObservation,
  camera: { slug: string; accessId: string | null },
): (QueueObservationInput & { accessId: string; confidence: number }) | null {
  if (!camera.accessId) return null;
  if (obs.queueLengthM === null) return null;
  if (obs.frozen) return null;
  if (obs.quality !== "estimated") return null;
  if (obs.confidence < CAMERA_MIN_CONFIDENCE_FOR_QUEUE) return null;
  return {
    accessId: camera.accessId,
    queueEnd: null,
    queueEndBearing: null,
    lengthM: Math.round(obs.queueLengthM),
    waitMinutes: null,
    crossingMinutes: null,
    quality: "estimated",
    source: `camera:${camera.slug}`,
    observedAt: obs.windowEnd,
    confidence: obs.confidence,
  };
}

/** Confiança numérica (0..1) → nível exibido. */
export function confidenceLevel(c: number): "high" | "medium" | "low" {
  return c >= 0.8 ? "high" : c >= CAMERA_MIN_CONFIDENCE_FOR_QUEUE ? "medium" : "low";
}
