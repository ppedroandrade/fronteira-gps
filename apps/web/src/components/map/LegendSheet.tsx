"use client";
import { useT } from "@/lib/locale";
import { COLORS } from "@/lib/map-style";
import { Sheet } from "./ui";

export function LegendSheet({ onClose, trafficAvailable }: { onClose: () => void; trafficAvailable: boolean }) {
  const { t } = useT();
  const traffic: Array<[string, string]> = [
    [COLORS.traffic.fluid, t.trafficFluid],
    [COLORS.traffic.moderate, t.trafficModerate],
    [COLORS.traffic.heavy, t.trafficHeavy],
    [COLORS.traffic.congested, t.trafficCongested],
    [COLORS.traffic.unknown, t.trafficUnknown],
  ];
  return (
    <Sheet title={t.legend} onClose={onClose} closeLabel={t.close} testId="legend-sheet">
      <ul className="grid grid-cols-2 gap-3 text-sm">
        {traffic.map(([c, label]) => (
          <li key={label} className="flex items-center gap-2.5">
            <span className="h-2.5 w-8 rounded-full" style={{ background: c }} aria-hidden />
            {label}
          </li>
        ))}
      </ul>
      {!trafficAvailable && <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{t.trafficNone}</p>}
      <hr className="my-4 border-black/10 dark:border-white/10" />
      <ul className="space-y-3 text-sm">
        <li className="flex items-center gap-3">
          <span
            className="h-2.5 w-8 rounded-sm"
            style={{ background: `repeating-linear-gradient(90deg, ${COLORS.blocked} 0 7px, transparent 7px 11px)` }}
            aria-hidden
          />
          {t.blocked}
        </li>
        <li className="flex items-center gap-3">
          <span className="h-2.5 w-8 rounded-full" style={{ background: COLORS.oneWay }} aria-hidden />
          {t.oneWay}
        </li>
        <li className="flex items-center gap-3">
          <span className="flex h-6 w-8 items-center justify-center" aria-hidden>
            <span className="relative block h-5 w-5 rounded-full border-[3px] bg-white" style={{ borderColor: COLORS.turnBan }}>
              <span className="absolute left-1/2 top-[-2px] h-5 w-[3px] -translate-x-1/2 rotate-45" style={{ background: COLORS.turnBan }} />
            </span>
          </span>
          {t.turnBan}
        </li>
        <li className="flex items-center gap-3">
          <span className="flex h-6 w-8 items-center justify-center text-lg" aria-hidden style={{ color: COLORS.report }}>
            ▲
          </span>
          {t.userReport}
        </li>
        <li className="flex items-center gap-3">
          <span className="flex h-6 w-8 items-center justify-center" aria-hidden>
            <span className="h-4 w-4 rounded-full" style={{ background: COLORS.camera }} />
          </span>
          {t.camera}
        </li>
        <li className="flex items-center gap-3">
          <span className="flex h-6 w-8 items-center justify-center" aria-hidden>
            <span className="h-4 w-4 rounded-md" style={{ background: COLORS.access }} />
          </span>
          {t.accessPoint}
        </li>
        <li className="flex items-center gap-3">
          <span className="flex h-6 w-8 items-center justify-center" aria-hidden>
            <span className="h-4 w-4 rounded-md" style={{ background: COLORS.pending }} />
          </span>
          {t.pendingAccess}
        </li>
        <li className="flex items-center gap-3">
          <span className="h-2.5 w-8 rounded-full" style={{ background: COLORS.route }} aria-hidden />
          {t.recommended}
        </li>
        <li className="flex items-center gap-3">
          <span
            className="h-2.5 w-8 rounded-sm"
            style={{ background: `repeating-linear-gradient(90deg, ${COLORS.alternative} 0 8px, transparent 8px 13px)` }}
            aria-hidden
          />
          {t.alternative}
        </li>
      </ul>
      <p className="mt-5 text-xs text-slate-500 dark:text-slate-400">{t.dataNotice}</p>
    </Sheet>
  );
}
