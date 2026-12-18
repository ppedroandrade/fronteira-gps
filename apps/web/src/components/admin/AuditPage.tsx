"use client";
import { Fragment, useEffect, useState } from "react";
import { adminFetch, errorMessage } from "./api";
import { fmtDateTime } from "./labels";
import type { AuditEntry } from "./types";
import { Alert, btn, Spinner } from "./ui";

const ACTION_LABEL: Record<string, string> = {
  create: "Criou",
  update: "Editou",
  delete: "Excluiu",
  set_status: "Mudou status",
  verify: "Verificou",
  observe: "Registrou observação",
  login: "Entrou",
  login_failed: "Falha de login",
  report_confirm: "Confirmou relato",
  report_dismiss: "Descartou relato",
  report_promote: "Promoveu relato",
};

const ENTITY_LABEL: Record<string, string> = {
  restriction: "Restrição",
  access_point: "Acesso",
  user_report: "Relato",
  admin_user: "Usuário",
};

export function AuditPage() {
  const [items, setItems] = useState<AuditEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    adminFetch<{ entries: AuditEntry[] }>("/api/admin/audit")
      .then((r) => setItems(r.entries))
      .catch((e) => setError(errorMessage(e)));
  }, []);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold">Auditoria</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Últimas 100 ações no painel.</p>
      </div>
      {error && <Alert tone="error">{error}</Alert>}
      {!items && !error && (
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <Spinner /> Carregando…
        </div>
      )}
      {items && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-ink-600 dark:bg-ink-800">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-ink-700 dark:text-slate-400">
              <tr>
                <th className="px-3 py-2">Quando</th>
                <th className="px-3 py-2">Quem</th>
                <th className="px-3 py-2">Ação</th>
                <th className="px-3 py-2">Item</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {items.map((e) => (
                <Fragment key={e.id}>
                  <tr className="border-t border-slate-100 dark:border-ink-600">
                    <td className="whitespace-nowrap px-3 py-2">{fmtDateTime(e.created_at)}</td>
                    <td className="px-3 py-2">{e.actor_email ?? "—"}</td>
                    <td className="px-3 py-2">{ACTION_LABEL[e.action] ?? e.action}</td>
                    <td className="px-3 py-2">
                      {ENTITY_LABEL[e.entity] ?? e.entity}
                      {e.entity_id ? <span className="ml-1 font-mono text-xs text-slate-400">{e.entity_id.slice(0, 8)}</span> : null}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {e.details != null && (
                        <button className={btn.ghost} onClick={() => setOpen(open === e.id ? null : e.id)}>
                          {open === e.id ? "Ocultar" : "Detalhes"}
                        </button>
                      )}
                    </td>
                  </tr>
                  {open === e.id && (
                    <tr>
                      <td colSpan={5} className="bg-slate-50 px-3 py-2 dark:bg-ink-700/50">
                        <pre className="max-h-72 overflow-auto whitespace-pre-wrap text-xs">{JSON.stringify(e.details, null, 2)}</pre>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
