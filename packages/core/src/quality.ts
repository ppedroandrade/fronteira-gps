/**
 * Transparência de dados: todo valor exibido ao usuário carrega a sua natureza.
 *
 * - real: medido/observado por fonte verificável (câmera autorizada, verificação em campo, órgão oficial).
 * - estimated: calculado a partir de modelo ou dados indiretos (ex.: velocidade padrão da via).
 * - simulated: gerado para teste/demonstração. NUNCA deve ser apresentado como real.
 * - unavailable: não há dado.
 */
export const DATA_QUALITIES = ["real", "estimated", "simulated", "unavailable"] as const;
export type DataQuality = (typeof DATA_QUALITIES)[number];

export const CONFIDENCE_LEVELS = ["high", "medium", "low", "none"] as const;
export type Confidence = (typeof CONFIDENCE_LEVELS)[number];

export interface QualifiedValue<T> {
  value: T | null;
  quality: DataQuality;
  confidence: Confidence;
  /** ISO 8601 do momento em que o dado foi observado/atualizado. null se indisponível. */
  updatedAt: string | null;
  source: string | null;
}

export function unavailable<T>(): QualifiedValue<T> {
  return { value: null, quality: "unavailable", confidence: "none", updatedAt: null, source: null };
}

/** Uma observação "real" ou "estimada" envelhece: após maxAge passa a ser indisponível. */
export function withFreshness<T>(
  v: QualifiedValue<T>,
  now: Date,
  maxAgeMs: number,
): QualifiedValue<T> {
  if (v.quality === "unavailable" || !v.updatedAt) return v;
  const age = now.getTime() - new Date(v.updatedAt).getTime();
  if (!Number.isFinite(age) || age > maxAgeMs || age < -5 * 60_000) return unavailable<T>();
  return v;
}
