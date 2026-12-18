"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useTheme } from "@/lib/theme";
import { adminFetch } from "./api";
import { btn, Spinner } from "./ui";

export interface AdminUser {
  email: string;
  role: "admin" | "editor";
}

const UserContext = createContext<AdminUser | null>(null);
export const useAdminUser = () => useContext(UserContext);

const NAV = [
  { href: "/admin", label: "Restrições", match: (p: string) => p === "/admin" || p.startsWith("/admin/restricoes") },
  { href: "/admin/acessos", label: "Acessos", match: (p: string) => p.startsWith("/admin/acessos") },
  { href: "/admin/relatos", label: "Relatos", match: (p: string) => p.startsWith("/admin/relatos") },
  { href: "/admin/cameras", label: "Câmeras", match: (p: string) => p.startsWith("/admin/cameras") },
  { href: "/admin/auditoria", label: "Auditoria", match: (p: string) => p.startsWith("/admin/auditoria"), adminOnly: true },
];

export function AdminShell({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AdminUser | null>(null);
  const [theme, setTheme] = useTheme();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    adminFetch<{ user: AdminUser }>("/api/admin/me")
      .then((r) => setUser(r.user))
      .catch(() => {
        /* 401 já redireciona */
      });
  }, []);

  async function logout() {
    await adminFetch("/api/admin/logout", { method: "POST", json: {} }).catch(() => {});
    router.replace("/admin/login");
    router.refresh();
  }

  return (
    <div className="min-h-dvh bg-slate-50 dark:bg-ink-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-ink-600 dark:bg-ink-800/90">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <Link href="/admin" className="flex items-center gap-2 font-bold tracking-tight">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600 text-white">F</span>
            <span>
              Fronteira GPS <span className="font-medium text-slate-500 dark:text-slate-400">· Painel</span>
            </span>
          </Link>
          <nav className="order-3 flex w-full gap-1 overflow-x-auto sm:order-none sm:w-auto">
            {NAV.filter((n) => !n.adminOnly || user?.role === "admin").map((n) => (
              <Link
                key={n.href}
                href={n.href}
                className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium ${
                  n.match(pathname)
                    ? "bg-brand-50 text-brand-700 dark:bg-brand-700/20 dark:text-brand-400"
                    : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-ink-700"
                }`}
              >
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2 text-sm">
            <button
              className={btn.ghost}
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              aria-label="Alternar tema"
              title="Alternar tema"
            >
              {theme === "dark" ? "☀️" : "🌙"}
            </button>
            {user ? (
              <span className="hidden text-slate-600 sm:inline dark:text-slate-300" data-testid="admin-user">
                {user.email} <span className="text-xs uppercase text-slate-400">({user.role})</span>
              </span>
            ) : (
              <Spinner />
            )}
            <Link href="/" className={btn.ghost}>
              Mapa
            </Link>
            <button className={btn.secondary} onClick={logout} data-testid="admin-logout">
              Sair
            </button>
          </div>
        </div>
      </header>
      <UserContext.Provider value={user}>
        <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
      </UserContext.Provider>
    </div>
  );
}
