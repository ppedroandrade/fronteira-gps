"use client";
import { useT } from "@/lib/locale";

export function StatusBanners({
  graphKind,
  graphAvailable,
}: {
  graphKind: "real" | "simulated" | null;
  graphAvailable: boolean | null;
}) {
  const { t } = useT();
  if (graphAvailable === false) {
    return (
      <div
        role="status"
        data-testid="banner-graph-unavailable"
        className="rounded-2xl bg-red-600 px-4 py-3 text-sm font-medium text-white shadow-lg"
      >
        {t.graphUnavailable}
      </div>
    );
  }
  if (graphKind === "simulated") {
    return (
      <div
        role="status"
        data-testid="banner-simulated"
        className="rounded-2xl bg-amber-400 px-4 py-3 text-sm font-semibold text-amber-950 shadow-lg"
      >
        ⚠ {t.graphSimulated}
      </div>
    );
  }
  return null;
}

export function RealtimeChip() {
  const { t } = useT();
  return (
    <span
      data-testid="chip-realtime"
      className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600 dark:bg-white/10 dark:text-slate-300"
    >
      <span className="h-2 w-2 rounded-full bg-[var(--color-traffic-unknown)]" aria-hidden />
      {t.realtimeUnavailable}
    </span>
  );
}
