"use client";
import { useCallback, useEffect, useState } from "react";

export type Theme = "light" | "dark";

/** Tema claro/escuro: preferência salva ou do sistema. */
export function useTheme(): [Theme, (t: Theme) => void] {
  const [theme, setThemeState] = useState<Theme>("light");
  useEffect(() => {
    const saved = localStorage.getItem("fgps-theme") as Theme | null;
    const initial = saved ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    setThemeState(initial);
    document.documentElement.classList.toggle("dark", initial === "dark");
  }, []);
  const setTheme = useCallback((t: Theme) => {
    setThemeState(t);
    localStorage.setItem("fgps-theme", t);
    document.documentElement.classList.toggle("dark", t === "dark");
  }, []);
  return [theme, setTheme];
}
