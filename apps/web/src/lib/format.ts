import type { Dict, Locale } from "./i18n";
import type { Confidence, DataQuality, RouteStepDto, ReportType } from "./api-client";

export function formatMinutes(min: number | null | undefined): string {
  if (min === null || min === undefined || !Number.isFinite(min)) return "—";
  const m = Math.max(1, Math.round(min));
  if (m < 60) return `${m}`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r === 0 ? `${h} h` : `${h} h ${r}`;
}

export function formatDistance(m: number | null | undefined, locale: Locale): string {
  if (m === null || m === undefined || !Number.isFinite(m)) return "—";
  if (m < 1000) return `${Math.round(m / 10) * 10} m`;
  return `${(m / 1000).toLocaleString(locale === "es" ? "es-PY" : "pt-BR", { maximumFractionDigits: 1 })} km`;
}

/** Hora local (fuso da região: America/Asuncion = America/Sao_Paulo hoje, UTC-3). */
export function formatClock(iso: string | null | undefined, locale: Locale): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString(locale === "es" ? "es-PY" : "pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Asuncion",
  });
}

export function qualityLabel(q: DataQuality, t: Dict): string {
  switch (q) {
    case "real":
      return t.real;
    case "estimated":
      return t.estimated;
    case "simulated":
      return t.simulated;
    default:
      return t.unavailable;
  }
}

export function confidenceLabel(c: Confidence, t: Dict): string {
  return c === "high" ? t.confHigh : c === "medium" ? t.confMedium : c === "low" ? t.confLow : t.confNone;
}

export function reportTypeLabel(type: ReportType, t: Dict): string {
  const map: Record<ReportType, string> = {
    accident: t.reportAccident,
    road_blocked: t.reportRoadBlocked,
    cones: t.reportCones,
    traffic_change: t.reportTrafficChange,
    enforcement: t.reportEnforcement,
    congestion: t.reportCongestion,
  };
  return map[type];
}

export function stepText(s: RouteStepDto, t: Dict): string {
  const road = s.roadName ?? t.unnamedRoad;
  if (s.type === "depart") return `${t.depart} ${road}`;
  if (s.type === "arrive") return t.arrive;
  const verb =
    s.modifier === "left"
      ? t.turnLeft
      : s.modifier === "right"
        ? t.turnRight
        : s.modifier === "slight_left"
          ? t.slightLeft
          : s.modifier === "slight_right"
            ? t.slightRight
            : s.modifier === "sharp_left"
              ? t.sharpLeft
              : s.modifier === "sharp_right"
                ? t.sharpRight
                : t.continue;
  return `${verb} ${t.onto} ${road}`;
}
