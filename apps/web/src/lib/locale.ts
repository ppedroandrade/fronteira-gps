"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { DICTS, type Dict, type Locale } from "./i18n";

export const LocaleContext = createContext<{ locale: Locale; t: Dict; setLocale: (l: Locale) => void }>({
  locale: "pt",
  t: DICTS.pt,
  setLocale: () => {},
});

export function useLocaleState(initial: Locale) {
  const [locale, setLocaleState] = useState<Locale>(initial);
  useEffect(() => {
    const saved = localStorage.getItem("fgps-locale");
    if (saved === "pt" || saved === "es") setLocaleState(saved);
  }, []);
  useEffect(() => {
    document.documentElement.lang = locale === "es" ? "es-PY" : "pt-BR";
  }, [locale]);
  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    localStorage.setItem("fgps-locale", l);
    document.cookie = `fgps-locale=${l}; Path=/; Max-Age=31536000; SameSite=Lax`;
  }, []);
  return { locale, t: DICTS[locale], setLocale };
}

export const useT = () => useContext(LocaleContext);
