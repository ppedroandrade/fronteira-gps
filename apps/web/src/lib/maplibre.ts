"use client";
// Carrega o MapLibre sob demanda e aponta o worker para o arquivo estático
// copiado por scripts/copy-maplibre-worker.mjs.
export const MAPLIBRE_WORKER_URL = "/vendor/maplibre-gl-worker.mjs";

let loading: Promise<typeof import("maplibre-gl")> | null = null;

export function loadMaplibre() {
  loading ??= import("maplibre-gl").then((m) => {
    m.setWorkerUrl(new URL(MAPLIBRE_WORKER_URL, window.location.origin).href);
    return m;
  });
  return loading;
}
