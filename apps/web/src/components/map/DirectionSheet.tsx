"use client";
import type { CrossingDirection, PlanResponse } from "@/lib/api-client";
import { useT } from "@/lib/locale";
import { IconBack, IconLocate, IconRetry } from "./icons";
import { RealtimeChip } from "./StatusBanners";
import { RouteCards } from "./RouteCards";
import type { GeoStatus } from "./useGeolocation";

export interface PlanUiState {
  status: "idle" | "loading" | "ok" | "error";
  plan: PlanResponse | null;
  error: string | null;
}

export function DirectionSheet({
  direction,
  onDirection,
  onBack,
  originKind,
  geoStatus,
  onUseLocation,
  planState,
  selected,
  onSelect,
  onRetry,
}: {
  direction: CrossingDirection | null;
  onDirection: (d: CrossingDirection) => void;
  onBack: () => void;
  originKind: "gps" | "manual" | "none";
  geoStatus: GeoStatus;
  onUseLocation: () => void;
  planState: PlanUiState;
  selected: number;
  onSelect: (i: number) => void;
  onRetry: () => void;
}) {
  const { t } = useT();

  if (!direction) {
    return (
      <div className="space-y-3">
        <h2 className="px-1 text-lg font-semibold">{t.chooseDirection}</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-1">
          <DirButton testId="dir-to_brazil" onClick={() => onDirection("to_brazil")} flag="🇧🇷" label={t.toBrazil} accent="from-emerald-500 to-emerald-700" />
          <DirButton testId="dir-to_paraguay" onClick={() => onDirection("to_paraguay")} flag="🇵🇾" label={t.toParaguay} accent="from-red-500 to-blue-700" />
        </div>
        <RealtimeChip />
        <p className="px-1 text-xs text-slate-500 dark:text-slate-400">{t.privacyNotice}</p>
      </div>
    );
  }

  const plan = planState.plan;
  const geoMsg =
    originKind === "manual"
      ? null
      : geoStatus === "denied"
        ? t.locationDenied
        : geoStatus === "unavailable"
          ? t.locationUnavailable
          : geoStatus === "locating"
            ? t.locating
            : originKind === "none"
              ? t.tapToSetOrigin
              : null;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onBack}
          aria-label={t.back}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl hover:bg-black/5 dark:hover:bg-white/10"
        >
          <IconBack />
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-semibold">
            {direction === "to_brazil" ? `🇧🇷 ${t.toBrazil}` : `🇵🇾 ${t.toParaguay}`}
          </h2>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
            {t.origin}:{" "}
            {originKind === "gps" ? t.myLocation : originKind === "manual" ? t.manualOrigin : t.tapToSetOrigin}
          </p>
        </div>
        {originKind !== "gps" && (
          <button
            type="button"
            onClick={onUseLocation}
            aria-label={t.useMyLocation}
            title={t.useMyLocation}
            className="flex h-12 shrink-0 items-center gap-1.5 rounded-2xl bg-brand-500 px-3 text-sm font-semibold text-white"
          >
            <IconLocate className="h-5 w-5" />
            <span className="hidden sm:inline">{t.useMyLocation}</span>
          </button>
        )}
      </div>

      {geoMsg && <p className="rounded-2xl bg-black/5 px-4 py-3 text-sm dark:bg-white/5">{geoMsg}</p>}

      <div className="flex flex-wrap items-center gap-2">
        <RealtimeChip />
        {plan && plan.restrictionsApplied > 0 && (
          <span className="rounded-full bg-red-50 px-3 py-1.5 text-xs font-medium text-red-800 dark:bg-red-500/10 dark:text-red-200">
            {plan.restrictionsApplied} {t.restrictionsApplied}
          </span>
        )}
      </div>

      {plan?.warnings.some((w) => w.code === "restriction_not_applied") && (
        <p className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-400/10 dark:text-amber-200">
          {t.restrictionNotApplied}
        </p>
      )}

      {planState.status === "loading" && !plan && (
        <div className="space-y-3" aria-busy="true">
          <p className="text-sm text-slate-500">{t.calculating}</p>
          <div className="h-36 animate-pulse rounded-3xl bg-black/5 dark:bg-white/5" />
        </div>
      )}

      {planState.status === "error" && planState.error && (
        <div className="flex items-center gap-3 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-900 dark:bg-red-500/10 dark:text-red-100" role="alert">
          <span className="flex-1">{planState.error}</span>
          <button
            type="button"
            onClick={onRetry}
            className="flex h-11 items-center gap-1.5 rounded-xl bg-white px-3 font-semibold text-red-700 shadow-sm dark:bg-ink-700 dark:text-red-200"
          >
            <IconRetry className="h-4 w-4" />
            {t.retry}
          </button>
        </div>
      )}

      {plan && <RouteCards plan={plan} selected={selected} onSelect={onSelect} />}

      <p className="px-1 pt-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400">{t.dataNotice}</p>
    </div>
  );
}

function DirButton({
  onClick,
  flag,
  label,
  accent,
  testId,
}: {
  onClick: () => void;
  flag: string;
  label: string;
  accent: string;
  testId: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={testId}
      className="group relative flex min-h-24 flex-col items-start justify-between overflow-hidden rounded-3xl border border-black/10 bg-white p-4 text-left shadow-sm transition-transform active:scale-[0.98] dark:border-white/10 dark:bg-ink-800"
    >
      <span className={`absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r ${accent}`} aria-hidden />
      <span className="text-3xl" aria-hidden>
        {flag}
      </span>
      <span className="text-base font-semibold leading-tight">{label}</span>
    </button>
  );
}
