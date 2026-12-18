import { CAMERA_KINDS, CAMERA_STREAM_TYPES, cameraAnalysisConfigSchema, isValidLngLat } from "@fronteira/core";
import { z } from "zod";
import { ApiError } from "./http";
import type { AdminCamera, CameraMetaInput } from "./repos/cameras";

const optText = (max: number) =>
  z.string().trim().max(max).nullish().transform((v) => v || null);
const webUrl = z
  .string()
  .trim()
  .max(500)
  .refine((v) => /^https?:\/\//i.test(v), "Use um endereço http(s)")
  .nullish()
  .transform((v) => v || null);
const streamUrl = z
  .string()
  .trim()
  .max(1000)
  .refine((v) => /^(rtsps?|https?|file):\/\//i.test(v), "Use rtsp://, http(s):// ou file://")
  .nullish()
  .transform((v) => v || null);

/** Metadados de uma fonte de câmera. Todos os campos opcionais (PATCH). */
export const cameraPatchSchema = z
  .object({
    slug: z.string().trim().regex(/^[a-z0-9][a-z0-9-]{1,80}$/, "Use letras minúsculas, números e hífens"),
    name: z.string().trim().min(3).max(200),
    owner: z.string().trim().min(2).max(200),
    side: z.enum(["BR", "PY"]),
    viewDescription: optText(1000),
    location: z
      .tuple([z.number(), z.number()])
      .refine(([lng, lat]) => isValidLngLat([lng, lat]), "Coordenada inválida")
      .nullable(),
    accessId: z.uuid().nullable(),
    sourcePageUrl: webUrl,
    termsUrl: webUrl,
    termsSummary: optText(2000),
    cameraKind: z.enum(CAMERA_KINDS),
    streamType: z.enum(CAMERA_STREAM_TYPES),
    streamUrl,
    dataSourceId: z.uuid().nullable(),
    analysisConfig: cameraAnalysisConfigSchema.nullable(),
  })
  .partial()
  .strict();
export type CameraPatch = z.output<typeof cameraPatchSchema>;

export const cameraCreateSchema = cameraPatchSchema.required({ slug: true, name: true, owner: true, side: true });

export const cameraAuthorizationSchema = z
  .object({
    status: z.enum(["pending_authorization", "authorized", "denied", "revoked"]),
    ref: optText(500),
    notes: optText(2000),
  })
  .strict();

export function mergeCameraInput(base: AdminCamera | null, p: CameraPatch): CameraMetaInput {
  const pick = <K extends keyof CameraMetaInput>(k: K, fallback: CameraMetaInput[K]): CameraMetaInput[K] =>
    (p[k as keyof CameraPatch] === undefined ? fallback : (p[k as keyof CameraPatch] as CameraMetaInput[K]));
  return {
    slug: pick("slug", base?.slug ?? ""),
    name: pick("name", base?.name ?? ""),
    owner: pick("owner", base?.owner ?? ""),
    side: pick("side", base?.side ?? "BR"),
    viewDescription: pick("viewDescription", base?.viewDescription ?? null),
    location: pick("location", base?.location ?? null),
    accessId: pick("accessId", base?.accessId ?? null),
    sourcePageUrl: pick("sourcePageUrl", base?.sourcePageUrl ?? null),
    termsUrl: pick("termsUrl", base?.termsUrl ?? null),
    termsSummary: pick("termsSummary", base?.termsSummary ?? null),
    cameraKind: pick("cameraKind", base?.cameraKind ?? "unknown"),
    streamType: pick("streamType", base?.streamType ?? "unknown"),
    streamUrl: pick("streamUrl", base?.streamUrl ?? null),
    dataSourceId: pick("dataSourceId", base?.dataSourceId ?? null),
    analysisConfig: pick("analysisConfig", base?.analysisConfig ?? null),
  };
}

/** Endereço de stream só pode ser guardado para fonte com autorização registrada. */
export function assertStreamAllowed(status: AdminCamera["authorizationStatus"], streamUrlValue: string | null) {
  if (streamUrlValue && status !== "authorized") {
    throw new ApiError(
      422,
      "camera_not_authorized",
      "Só é possível cadastrar o endereço do stream depois que a autorização do dono for registrada.",
    );
  }
}

/** Converte violações de unicidade/FK do Postgres em erros legíveis. */
export function mapCameraDbError(e: unknown): never {
  const code = (e as { code?: string }).code;
  if (code === "23505") throw new ApiError(409, "slug_taken", "Já existe uma câmera com esse identificador");
  if (code === "23503") throw new ApiError(422, "invalid_reference", "Acesso ou fonte de dados inexistente");
  if (code === "23514") throw new ApiError(422, "constraint_violation", "Dados violam as regras de autorização da câmera");
  throw e;
}
