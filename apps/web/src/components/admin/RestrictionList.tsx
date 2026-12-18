"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { adminFetch, errorMessage } from "./api";
import { useAdminUser } from "./AdminShell";
import { fmtDateTime, scheduleSummary, SOURCE_LABEL, STATUS_CLASS, STATUS_LABEL, TYPE_LABEL, DIRECTION_LABEL } from "./labels";
import type { AdminRestriction } from "./types";
import { Alert, Badge, btn, ConfirmDialog, Spinner } from "./ui";

const FILTERS = [
  { value: "", label: "Todas" },
  { value: "active", label: "Ativas" },
  { value: "pending_review", label: "Em revisão" },
  { value: "inactive", label: "Inativas" },
];

export function RestrictionList() {
  const user = useAdminUser();
  const [status, setStatus] = useState("");
  const [items, setItems] = useState<AdminRestriction[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<AdminRestriction | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const q = status ? `?status=${status}` : "";
      const r = await adminFetch<{ restrictions: AdminRestriction[] }>(`/api/admin/restrictions${q}`);
      setItems(r.restrictions);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [status]);

  useEffect(() => {
    setItems(null);
    void load();
  }, [load]);

  async function act(id: string, fn: () => Promise<unknown>) {
    setBusyId(id);
    setError(null);
    try {
      await fn();
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusyId(null);
    }
  }

  const setStatusOf = (r: AdminRestriction, s: string) =>
    act(r.id, () => adminFetch(`/api/admin/restrictions/${r.id}/status`, { method: "POST", json: { status: s } }));
  const verify = (r: AdminRestriction) =>
    act(r.id, () => adminFetch(`/api/admin/restrictions/${r.id}/verify`, { method: "POST", json: {} }));

  async function confirmDelete() {
    if (!toDelete) return;
    const id = toDelete.id;
    await act(id, () => adminFetch(`/api/admin/restrictions/${id}`, { method: "DELETE" }));
    setToDelete(null);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Restrições locais</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Somente restrições <strong>ativas</strong> e em vigor afetam o cálculo de rotas.
          </p>
        </div>
        <Link href="/admin/restricoes/nova" className={btn.primary} data-testid="new-restriction">
          + Nova restrição
        </Link>
      </div>

      <div className="flex gap-1 overflow-x-auto">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            onClick={() => setStatus(f.value)}
            className={`whitespace-nowrap rounded-full px-3 py-1 text-sm font-medium ${
              status === f.value
                ? "bg-ink-900 text-white dark:bg-white dark:text-ink-900"
                : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-ink-800 dark:text-slate-300 dark:ring-ink-600"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {error && <Alert tone="error">{error}</Alert>}
      {!items && !error && (
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <Spinner /> Carregando…
        </div>
      )}
      {items && items.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-ink-600">
          Nenhuma restrição cadastrada{status ? " com este filtro" : ""}.
        </div>
      )}

      <ul className="space-y-3">
        {items?.map((r) => (
          <li
            key={r.id}
            data-testid="restriction-row"
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-ink-600 dark:bg-ink-800"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-semibold">{r.title}</h2>
                  <Badge className={STATUS_CLASS[r.status] ?? ""}>{STATUS_LABEL[r.status] ?? r.status}</Badge>
                  <Badge className="bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300">{TYPE_LABEL[r.type]}</Badge>
                  {r.inEffectNow && (
                    <Badge className="bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300">Em vigor agora</Badge>
                  )}
                </div>
                {r.roadName && <p className="text-sm text-slate-600 dark:text-slate-300">{r.roadName}</p>}
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {scheduleSummary(r)}
                  {r.type === "closure" ? ` · ${DIRECTION_LABEL[r.direction]}` : ""}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Fonte: {SOURCE_LABEL[r.sourceType] ?? r.sourceType}
                  {r.sourceDetail ? ` (${r.sourceDetail})` : ""} · Última verificação: {fmtDateTime(r.lastVerifiedAt)} ·
                  Atualizada: {fmtDateTime(r.updatedAt)}
                </p>
                <MatchLine match={r.match} />
              </div>
              <div className="flex flex-wrap gap-2">
                {r.status === "active" ? (
                  <button className={btn.secondary} disabled={busyId === r.id} onClick={() => setStatusOf(r, "inactive")}>
                    Desativar
                  </button>
                ) : (
                  <button className={btn.secondary} disabled={busyId === r.id} onClick={() => setStatusOf(r, "active")}>
                    Ativar
                  </button>
                )}
                <button className={btn.secondary} disabled={busyId === r.id} onClick={() => verify(r)}>
                  Verificado agora
                </button>
                <Link className={btn.secondary} href={`/admin/restricoes/${r.id}`}>
                  Editar
                </Link>
                {user?.role === "admin" && (
                  <button className={btn.danger} disabled={busyId === r.id} onClick={() => setToDelete(r)}>
                    Excluir
                  </button>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>

      <ConfirmDialog
        open={!!toDelete}
        title="Excluir restrição?"
        body={
          <>
            “{toDelete?.title}” será excluída definitivamente. Para suspender temporariamente, prefira{" "}
            <strong>Desativar</strong>.
          </>
        }
        confirmLabel="Excluir"
        busy={busyId === toDelete?.id}
        onCancel={() => setToDelete(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}

function MatchLine({ match }: { match: AdminRestriction["match"] }) {
  if (!match) return <p className="text-xs text-slate-400">Malha não carregada: associação não verificada.</p>;
  if (match.matched && match.warnings.length === 0) {
    return (
      <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
        ✓ Associada à malha ({match.blockedEdges} trecho(s) bloqueado(s), {match.bannedTurns} conversão(ões))
      </p>
    );
  }
  return (
    <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
      {match.matched ? "✓ Associada, com avisos: " : "⚠ Não associada à malha: "}
      {match.warnings.join(" ")}
    </p>
  );
}
