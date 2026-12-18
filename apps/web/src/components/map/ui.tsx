"use client";
import type { ReactNode } from "react";

export function IconButton({
  label,
  onClick,
  children,
  active,
  className = "",
  testId,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  active?: boolean;
  className?: string;
  testId?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      data-testid={testId}
      onClick={onClick}
      className={`flex h-12 w-12 items-center justify-center rounded-2xl transition-colors focus-visible:outline-2 focus-visible:outline-brand-500 ${
        active
          ? "bg-brand-500 text-white"
          : "text-ink-800 hover:bg-black/5 dark:text-slate-100 dark:hover:bg-white/10"
      } ${className}`}
    >
      {children}
    </button>
  );
}

export function Sheet({
  title,
  onClose,
  closeLabel,
  children,
  testId,
}: {
  title: string;
  onClose: () => void;
  closeLabel: string;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center md:items-center" role="dialog" aria-modal="true" aria-label={title} data-testid={testId}>
      <button type="button" aria-label={closeLabel} className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div className="relative z-10 max-h-[85vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl md:max-w-md md:rounded-3xl dark:bg-ink-800">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button
            type="button"
            aria-label={closeLabel}
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-black/5 text-xl dark:bg-white/10"
          >
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Badge({ children, tone = "gray", testId }: { children: ReactNode; tone?: "gray" | "amber" | "blue" | "green" | "red"; testId?: string }) {
  const tones = {
    gray: "bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200",
    amber: "bg-amber-100 text-amber-900 dark:bg-amber-400/20 dark:text-amber-200",
    blue: "bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-100",
    green: "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/20 dark:text-emerald-200",
    red: "bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-200",
  } as const;
  return (
    <span data-testid={testId} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${tones[tone]}`}>
      {children}
    </span>
  );
}
