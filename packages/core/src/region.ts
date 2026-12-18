import type { BBox, LngLat } from "./geo";
import { inBBox, isValidLngLat } from "./geo";

/**
 * Área inicial de operação: Ciudad del Este (PY), Foz do Iguaçu (BR) e a
 * Ponte Internacional da Amizade. Retângulo deliberadamente amplo; o recorte
 * fino é feito pelos dados do grafo viário importado.
 */
export const OPERATION_BBOX: BBox = {
  minLon: -54.7,
  minLat: -25.6,
  maxLon: -54.5,
  maxLat: -25.44,
};

/** Centro aproximado da cabeceira da ponte, apenas para enquadrar o mapa. */
export const MAP_DEFAULT_CENTER: LngLat = [-54.6, -25.51];
export const MAP_DEFAULT_ZOOM = 13.5;

export type CoordinateCheck =
  | { ok: true }
  | { ok: false; reason: "invalid_coordinate" | "outside_operation_area" };

export function checkOperationCoordinate(p: unknown, bbox: BBox = OPERATION_BBOX): CoordinateCheck {
  if (!isValidLngLat(p)) return { ok: false, reason: "invalid_coordinate" };
  if (!inBBox(p, bbox)) return { ok: false, reason: "outside_operation_area" };
  return { ok: true };
}
