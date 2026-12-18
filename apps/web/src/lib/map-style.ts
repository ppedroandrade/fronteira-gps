/**
 * Estilos de mapa base (vetoriais, dados OpenStreetMap). Padrão: OpenFreeMap,
 * serviço gratuito e sem chave. Pode ser trocado por variável de ambiente
 * (ex.: servidor de tiles próprio) sem alterar código.
 * Política: https://openfreemap.org — respeitar atribuição OSM (exibida pelo MapLibre).
 */
export const MAP_STYLE_LIGHT =
  process.env.NEXT_PUBLIC_MAP_STYLE_LIGHT ?? "https://tiles.openfreemap.org/styles/liberty";
export const MAP_STYLE_DARK =
  process.env.NEXT_PUBLIC_MAP_STYLE_DARK ?? "https://tiles.openfreemap.org/styles/dark";

export const COLORS = {
  route: "#1f7aff",
  routeCasing: "#0a3d91",
  alternative: "#8b95a7",
  blocked: "#dc2626",
  oneWay: "#7c3aed",
  turnBan: "#e11d48",
  report: "#f59e0b",
  camera: "#0ea5e9",
  access: "#0f766e",
  pending: "#a16207",
  traffic: {
    fluid: "#16a34a",
    moderate: "#eab308",
    heavy: "#f97316",
    congested: "#dc2626",
    blocked: "#7f1d1d",
    unknown: "#9ca3af",
  },
} as const;
