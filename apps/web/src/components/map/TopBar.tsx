"use client";
import type { Locale } from "@/lib/i18n";
import { useT } from "@/lib/locale";
import type { Theme } from "@/lib/theme";
import { IconBridge, IconLayers, IconMoon, IconSun } from "./icons";
import { IconButton } from "./ui";

export function TopBar({
  theme,
  onTheme,
  onLegend,
}: {
  theme: Theme;
  onTheme: (t: Theme) => void;
  onLegend: () => void;
}) {
  const { t, locale, setLocale } = useT();
  return (
    <header className="glass pointer-events-auto absolute inset-x-3 top-[calc(env(safe-area-inset-top)+0.75rem)] z-20 flex h-16 items-center gap-2 rounded-3xl px-3 md:right-auto md:w-[400px]">
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-md">
          <IconBridge className="h-6 w-6" />
        </span>
        <div className="min-w-0 leading-tight">
          <p className="truncate text-[15px] font-semibold tracking-tight">{t.appName}</p>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">{t.tagline}</p>
        </div>
      </div>
      <div className="flex items-center rounded-2xl bg-black/5 p-1 dark:bg-white/10" role="group" aria-label="Idioma / Idioma">
        {(["pt", "es"] as Locale[]).map((l) => (
          <button
            key={l}
            type="button"
            onClick={() => setLocale(l)}
            aria-pressed={locale === l}
            data-testid={`locale-${l}`}
            className={`h-10 min-w-10 rounded-xl px-2 text-sm font-semibold uppercase ${
              locale === l ? "bg-white text-ink-900 shadow dark:bg-ink-600 dark:text-white" : "text-slate-500"
            }`}
          >
            {l}
          </button>
        ))}
      </div>
      <IconButton
        label={theme === "dark" ? t.themeLight : t.themeDark}
        onClick={() => onTheme(theme === "dark" ? "light" : "dark")}
        testId="toggle-theme"
      >
        {theme === "dark" ? <IconSun /> : <IconMoon />}
      </IconButton>
      <IconButton label={t.legend} onClick={onLegend} testId="open-legend">
        <IconLayers />
      </IconButton>
    </header>
  );
}
