/**
 * Limitador em memória (janela deslizante simples). Adequado para uma instância.
 * Para múltiplas instâncias, trocar por Redis (ver docs/adr/0004).
 */
const buckets = new Map<string, number[]>();

export function rateLimit(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
  const arr = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (arr.length >= limit) {
    buckets.set(key, arr);
    return false;
  }
  arr.push(now);
  buckets.set(key, arr);
  if (buckets.size > 50_000) buckets.clear();
  return true;
}

export function resetRateLimits() {
  buckets.clear();
}
