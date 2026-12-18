"use client";
import { useState } from "react";
import type { PlanResponse, QualifiedValue, RouteOptionDto } from "@/lib/api-client";
import { confidenceLabel, formatClock, formatDistance, formatMinutes, qualityLabel, stepText } from "@/lib/format";
import { useT } from "@/lib/locale";
import { IconChevron, IconTurn } from "./icons";
import { Badge } from "./ui";

function Metric({ label, v, testId }: { label: string; v: QualifiedValue<number>; testId: string }) {
  const { t, locale } = useT();
  const missing = v.value === null || v.quality === "unavailable";
  return (
    <div data-testid={testId} data-quality={v.quality} className="rounded-2xl bg-black/[0.04] px-3 py-2 dark:bg-white/[0.06]">
      <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</p>
      <p className={`text-base font-semibold ${missing ? "text-slate-400 dark:text-slate-500" : ""}`}>
        {missing ? t.unavailable : `${formatMinutes(v.value)} ${t.minutes}`}
      </p>
      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
        {missing
          ? "—"
          : `${qualityLabel(v.quality, t)} · ${t.confidence.toLowerCase()} ${confidenceLabel(v.confidence, t)}`}
        {!missing && v.quality === "real" && v.updatedAt ? ` · ${formatClock(v.updatedAt, locale)}` : ""}
      </p>
    </div>
  );
}

function Card({
  option,
  index,
  selected,
  onSelect,
  generatedAt,
}: {
  option: RouteOptionDto;
  index: number;
  selected: boolean;
  onSelect: () => void;
  generatedAt: string;
}) {
  const { t, locale } = useT();
  const [showSteps, setShowSteps] = useState(false);
  const pending = option.access.status === "pending_validation";
  const isRecommended = index === 0 && option.available;

  return (
    <li>
      <div
        role="button"
        tabIndex={0}
        aria-pressed={selected}
        data-testid="route-card"
        data-access={option.access.slug}
        onClick={onSelect}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onSelect()}
        className={`w-full cursor-pointer rounded-3xl border p-4 text-left transition-colors ${
          selected
            ? "border-brand-500 bg-brand-50/70 ring-2 ring-brand-500/30 dark:bg-brand-500/10"
            : "border-black/10 bg-white hover:border-black/20 dark:border-white/10 dark:bg-ink-800"
        } ${option.available ? "" : "opacity-70"}`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="min-w-0 flex-1 truncate text-[15px] font-semibold">{option.access.name}</h3>
          {isRecommended && <Badge tone="blue">{t.recommended}</Badge>}
          {pending && (
            <Badge tone="amber" testId="badge-pending">
              {t.accessNotValidated}
            </Badge>
          )}
        </div>

        {option.available ? (
          <>
            <div className="mt-2 flex items-end gap-3">
              <p className="text-4xl font-bold tracking-tight" data-testid="route-total">
                {formatMinutes(option.totalMinutes)}
                <span className="ml-1 text-lg font-semibold text-slate-500">{t.minutes}</span>
              </p>
              <div className="pb-1 text-xs text-slate-500 dark:text-slate-400">
                <p className="font-medium">{option.totalIsPartial ? t.partialTotal : t.total}</p>
                <p>
                  {formatDistance(option.distanceM, locale)} ·{" "}
                  {option.target === "queue_end" ? t.toQueueEnd : t.toAccess}
                </p>
              </div>
            </div>
            {option.totalIsPartial && (
              <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">{t.partialHint}</p>
            )}
            <div className="mt-3 grid grid-cols-3 gap-2">
              <Metric label={t.drive} v={option.driveTime} testId="metric-drive" />
              <Metric label={t.queue} v={option.queueWaitMinutes} testId="metric-queue" />
              <Metric label={t.crossing} v={option.crossingMinutes} testId="metric-crossing" />
            </div>
            <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
              {t.updatedAt} {formatClock(generatedAt, locale)}
            </p>
          </>
        ) : (
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{t.noRoute}</p>
        )}
      </div>

      {selected && option.route && option.route.steps.length > 0 && (
        <div className="mt-2">
          <button
            type="button"
            onClick={() => setShowSteps((s) => !s)}
            aria-expanded={showSteps}
            className="flex h-12 w-full items-center justify-between rounded-2xl px-4 text-sm font-medium text-brand-600 hover:bg-black/5 dark:text-brand-400 dark:hover:bg-white/5"
          >
            {showSteps ? t.hideSteps : t.steps}
            <IconChevron className={`h-5 w-5 ${showSteps ? "rotate-180" : ""}`} />
          </button>
          {showSteps && (
            <ol className="mt-1 space-y-1" data-testid="route-steps">
              {option.route.steps.map((s, i) => (
                <li key={i} className="flex items-center gap-3 rounded-2xl px-3 py-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/5 dark:bg-white/10">
                    {s.type === "arrive" ? "◎" : <IconTurn modifier={s.type === "turn" ? s.modifier : null} className="h-5 w-5" />}
                  </span>
                  <span className="min-w-0 flex-1 text-sm">{stepText(s, t)}</span>
                  {s.distanceM > 0 && (
                    <span className="shrink-0 text-xs text-slate-500">{formatDistance(s.distanceM, locale)}</span>
                  )}
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </li>
  );
}

export function RouteCards({
  plan,
  selected,
  onSelect,
}: {
  plan: PlanResponse;
  selected: number;
  onSelect: (i: number) => void;
}) {
  const { t } = useT();
  if (plan.options.length === 0) {
    return <p className="rounded-2xl bg-black/5 p-4 text-sm dark:bg-white/5">{t.noAccesses}</p>;
  }
  return (
    <div>
      {plan.basis === "drive_only" && (
        <p className="mb-2 text-xs text-slate-500 dark:text-slate-400" data-testid="basis-drive-only">
          {t.comparisonDriveOnly}
        </p>
      )}
      <ul className="space-y-3">
        {plan.options.map((o, i) => (
          <Card
            key={o.access.id}
            option={o}
            index={i}
            selected={i === selected}
            onSelect={() => onSelect(i)}
            generatedAt={plan.generatedAt}
          />
        ))}
      </ul>
    </div>
  );
}
