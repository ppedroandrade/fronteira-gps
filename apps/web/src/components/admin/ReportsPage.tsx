"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { adminFetch, errorMessage } from "./api";
import { AdminMap, type AdminMarker } from "./AdminMap";
import { CONFIDENCE_LABEL, fmtDateTime, REPORT_STATUS_LABEL, REPORT_TYPE_LABEL } from "./labels";
import type { AdminReport } from "./types";
import { Alert, Badge, btn, Spinner } from "./ui";

const STATUS_CLS: Record<string, string> = {
  open: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  confirmed: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
  promoted: "bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300",
  dismissed: "bg-slate-200 text-slate-700 dark:bg-slate-700/60 dark:text-slate-300",
  expired: "bg-slate-200 text-slate-700 dark:bg-slate-700/60 dark:text-slate-300",
};

export function ReportsPage() {
  const [items, setItems] = useState<AdminReport[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setItems((await adminFetch<{ reports: AdminReport[] }>("/api/admin/reports")).reports);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function moderate(id: string, action: "confirm" | "dismiss") {
    setBusy(id);
    setError(null);
    try {
      await adminFetch(`/api/admin/reports/${id}/moderate`, { method: "POST", json: { action } });
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  const now = Date.now();
  const markers = useMemo<AdminMarker[]>(
    () =>
      (items ?? [])
        .filter((r) => (r.status === "open" || r.status === "confirmed") && new Date(r.expiresAt).getTime() > now)
        .map((r) => ({
          id: r.id,
          coord: r.location,
          label: REPORT_TYPE_LABEL[r.type] ?? r.type,
          color: r.id === selected ? "#dc2626" : "#f59e0b",
        })),
    [items, selected, now],
  );
  const center = useMemo(() => items?.find((r) => r.id === selected)?.location, [items, selected]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold">Relatos de usuários</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Relatos nunca alteram as rotas sozinhos. Para afetar o roteamento, confira e <strong>promova</strong> a uma restrição.
        </p>
      </div>
      {error && <Alert tone="error">{error}</Alert>}
      <AdminMap className="h-64" markers={markers} center={center} />
      {!items && !error && (
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <Spinner /> Carregando…
        </div>
      )}
      {items && items.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-ink-600">
          Nenhum relato recebido.
        </div>
      )}
      <ul className="space-y-2">
        {items?.map((r) => {
          const expired = new Date(r.expiresAt).getTime() <= now;
          const status = expired && (r.status === "open" || r.status === "confirmed") ? "expired" : r.status;
          const actionable = status === "open" || status === "confirmed";
          return (
            <li
              key={r.id}
              className={`rounded-2xl border bg-white p-3 shadow-sm dark:bg-ink-800 ${
                selected === r.id ? "border-brand-500" : "border-slate-200 dark:border-ink-600"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <button className="min-w-0 flex-1 text-left" onClick={() => setSelected(r.id)}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{REPORT_TYPE_LABEL[r.type] ?? r.type}</span>
                    <Badge className={STATUS_CLS[status] ?? ""}>{REPORT_STATUS_LABEL[status] ?? status}</Badge>
                    <span className="text-xs text-slate-500">
                      confiança {CONFIDENCE_LABEL[r.confidence] ?? r.confidence} · {r.confirmations} confirmação(ões) ·{" "}
                      {r.disputes} contestação(ões)
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Enviado {fmtDateTime(r.createdAt)} · expira {fmtDateTime(r.expiresAt)} · {r.location[1].toFixed(5)},{" "}
                    {r.location[0].toFixed(5)}
                  </div>
                  {r.note && <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">“{r.note}”</p>}
                </button>
                {actionable && (
                  <div className="flex flex-wrap gap-2">
                    {r.status !== "confirmed" && (
                      <button className={btn.secondary} disabled={busy === r.id} onClick={() => moderate(r.id, "confirm")}>
                        Confirmar
                      </button>
                    )}
                    <button className={btn.secondary} disabled={busy === r.id} onClick={() => moderate(r.id, "dismiss")}>
                      Descartar
                    </button>
                    <Link
                      className={btn.primary}
                      href={`/admin/restricoes/nova?report=${r.id}&lon=${r.location[0]}&lat=${r.location[1]}&type=${r.type}`}
                    >
                      Promover
                    </Link>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
