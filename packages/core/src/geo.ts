/**
 * Utilidades geográficas puras (WGS84). Sem dependências externas.
 * Coordenadas sempre na ordem [lon, lat] (mesma convenção do GeoJSON).
 */
export type LngLat = readonly [lon: number, lat: number];

const EARTH_RADIUS_M = 6_371_008.8;
const toRad = (d: number) => (d * Math.PI) / 180;
const toDeg = (r: number) => (r * 180) / Math.PI;

export function isValidLngLat(p: unknown): p is LngLat {
  return (
    Array.isArray(p) &&
    p.length === 2 &&
    typeof p[0] === "number" &&
    typeof p[1] === "number" &&
    Number.isFinite(p[0]) &&
    Number.isFinite(p[1]) &&
    p[0] >= -180 &&
    p[0] <= 180 &&
    p[1] >= -90 &&
    p[1] <= 90
  );
}

/** Distância em metros (haversine). */
export function distanceM(a: LngLat, b: LngLat): number {
  const dLat = toRad(b[1] - a[1]);
  const dLon = toRad(b[0] - a[0]);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Rumo inicial de a para b em graus [0, 360). */
export function bearingDeg(a: LngLat, b: LngLat): number {
  const φ1 = toRad(a[1]);
  const φ2 = toRad(b[1]);
  const Δλ = toRad(b[0] - a[0]);
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

/** Diferença angular absoluta em [0, 180]. */
export function angleDiffDeg(a: number, b: number): number {
  const d = Math.abs(((a - b) % 360) + 360) % 360;
  return d > 180 ? 360 - d : d;
}

/** Diferença com sinal em (-180, 180]; positivo = virar à direita. */
export function signedTurnDeg(fromBearing: number, toBearing: number): number {
  let d = (toBearing - fromBearing) % 360;
  if (d > 180) d -= 360;
  if (d <= -180) d += 360;
  return d;
}

/**
 * Projeção equiretangular local (metros) em torno de uma latitude de referência.
 * Suficiente para distâncias de poucos quilômetros (área de operação da fronteira).
 */
function project(p: LngLat, refLat: number): [number, number] {
  const k = Math.cos(toRad(refLat));
  return [toRad(p[0]) * EARTH_RADIUS_M * k, toRad(p[1]) * EARTH_RADIUS_M];
}

export interface SegmentProjection {
  distanceM: number;
  /** Fração ao longo do segmento [0, 1]. */
  t: number;
  point: LngLat;
}

export function projectOnSegment(p: LngLat, a: LngLat, b: LngLat): SegmentProjection {
  const refLat = p[1];
  const [px, py] = project(p, refLat);
  const [ax, ay] = project(a, refLat);
  const [bx, by] = project(b, refLat);
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const point: LngLat = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const ex = ax + dx * t - px;
  const ey = ay + dy * t - py;
  return { distanceM: Math.sqrt(ex * ex + ey * ey), t, point };
}

export interface LineProjection extends SegmentProjection {
  /** Índice do segmento da polilinha (entre coords[i] e coords[i+1]). */
  segmentIndex: number;
  /** Rumo local da polilinha no ponto projetado. */
  bearing: number;
  /** Distância desde o início da polilinha até o ponto projetado. */
  alongM: number;
}

export function projectOnLine(p: LngLat, coords: readonly LngLat[]): LineProjection | null {
  if (coords.length < 2) return null;
  let best: LineProjection | null = null;
  let acc = 0;
  for (let i = 0; i < coords.length - 1; i++) {
    const a = coords[i]!;
    const b = coords[i + 1]!;
    const seg = distanceM(a, b);
    const proj = projectOnSegment(p, a, b);
    if (!best || proj.distanceM < best.distanceM) {
      best = { ...proj, segmentIndex: i, bearing: bearingDeg(a, b), alongM: acc + seg * proj.t };
    }
    acc += seg;
  }
  return best;
}

export function lineLengthM(coords: readonly LngLat[]): number {
  let total = 0;
  for (let i = 0; i < coords.length - 1; i++) total += distanceM(coords[i]!, coords[i + 1]!);
  return total;
}

export interface BBox {
  minLon: number;
  minLat: number;
  maxLon: number;
  maxLat: number;
}

export function inBBox(p: LngLat, b: BBox): boolean {
  return p[0] >= b.minLon && p[0] <= b.maxLon && p[1] >= b.minLat && p[1] <= b.maxLat;
}
