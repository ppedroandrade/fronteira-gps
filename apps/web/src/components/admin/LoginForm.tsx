"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { adminFetch, errorMessage } from "./api";
import { Alert, btn, Field, inputCls, Spinner } from "./ui";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await adminFetch("/api/admin/login", { method: "POST", json: { email, password }, redirectOn401: false });
      router.replace("/admin");
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-gradient-to-br from-brand-50 to-slate-100 px-4 dark:from-ink-900 dark:to-ink-800">
      <form
        onSubmit={submit}
        className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-6 shadow-xl ring-1 ring-black/5 dark:bg-ink-800 dark:ring-white/10"
      >
        <div className="flex items-center gap-2">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-600 text-lg font-bold text-white">F</span>
          <div>
            <h1 className="text-lg font-bold leading-tight">Fronteira GPS</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">Painel administrativo</p>
          </div>
        </div>
        {error && <Alert tone="error">{error}</Alert>}
        <Field label="E-mail">
          <input
            className={inputCls}
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            data-testid="admin-email"
          />
        </Field>
        <Field label="Senha">
          <input
            className={inputCls}
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            data-testid="admin-password"
          />
        </Field>
        <button type="submit" className={`${btn.primary} w-full`} disabled={busy} data-testid="admin-submit">
          {busy ? <Spinner /> : null} Entrar
        </button>
        <p className="text-center text-xs text-slate-500 dark:text-slate-400">
          Acesso restrito à equipe. Usuários são criados com <code>pnpm admin:create</code>.
        </p>
      </form>
    </div>
  );
}
