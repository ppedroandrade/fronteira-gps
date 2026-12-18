"use client";
import type { LngLat } from "@fronteira/core";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AdminApiError, adminFetch, errorMessage } from "./api";
import { AdminMap, type AdminMarker } from "./AdminMap";
import { useAdminUser } from "./AdminShell";
import {
  ACCESS_STATUS_CLASS,
  ACCESS_STATUS_LABEL,
  CROSSING_LABEL,
  fmtDateTime,
  isoToLocalInput,
  localInputToIso,
  QUALITY_LABEL,
} from "./labels";
import type { AdminAccess } from "./types";
import { Alert, Badge, btn, Card, Field, inputCls, Spinner } from "./ui";

export function AccessesPage() {
  const user = useAdminUser();
  const isAdmin = user?.role === "admin";
  const [items, setItems] = useState<AdminAccess[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<AdminAccess | "new" | null>(null);
  const [observing, setObserving] = useState<AdminAccess | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await adminFetch<{ accesses: AdminAccess[] }>("/api/admin/accesses");
      setItems(r.accesses);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Acessos à ponte</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Somente acessos <strong>Validados</strong> viram rotas operacionais para o público.
          </p>
        </div>
        {isAdmin && (
          <button className={btn.primary} onClick={() => setEditing("new")} data-testid="new-access">
            + Novo acesso
          </button>
        )}
      </div>
      {!isAdmin && user && (
        <Alert tone="info">Seu papel (editor) permite registrar observações de fila. Criar e validar acessos exige papel admin.</Alert>
      )}
      {error && <Alert tone="error">{error}</Alert>}
      {notice && <Alert tone="ok">{notice}</Alert>}

      {editing && (
        <AccessForm
          access={editing === "new" ? null : editing}
          onCancel={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            setNotice("Acesso salvo.");
            await load();
          }}
        />
      )}
      {observing && (
        <ObservationForm
          access={observing}
          onCancel={() => setObserving(null)}
          onSaved={async () => {
            setObserving(null);
            setNotice("Observação registrada.");
            await load();
          }}
        />
      )}

      {!items && !error && (
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <Spinner /> Carregando…
        </div>
      )}
      {items && items.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-ink-600">
          Nenhum acesso cadastrado.
        </div>
      )}
      <ul className="grid gap-3 md:grid-cols-2">
        {items?.map((a) => (
          <li key={a.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-ink-600 dark:bg-ink-800" data-testid="access-row">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-semibold">{a.name}</h2>
              <Badge className={ACCESS_STATUS_CLASS[a.status] ?? ""}>{ACCESS_STATUS_LABEL[a.status]}</Badge>
              <Badge className="bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300">{CROSSING_LABEL[a.direction]}</Badge>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {a.slug} · Última verificação: {fmtDateTime(a.lastVerifiedAt)}
            </p>
            {a.description && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{a.description}</p>}
            <div className="mt-2 rounded-lg bg-slate-50 p-2 text-xs text-slate-600 dark:bg-ink-700/60 dark:text-slate-300">
              {a.latestObservation ? (
                <>
                  <div className="font-semibold">
                    Última observação: {fmtDateTime(a.latestObservation.observedAt)} ·{" "}
                    {QUALITY_LABEL[a.latestObservation.quality]}
                  </div>
                  <div>
                    Fila: {num(a.latestObservation.lengthM, "m")} · Espera: {num(a.latestObservation.waitMinutes, "min")} · Travessia:{" "}
                    {num(a.latestObservation.crossingMinutes, "min")}
                    {a.latestObservation.queueEnd ? " · final da fila marcado" : ""}
                  </div>
                  <div>Fonte: {a.latestObservation.source}</div>
                </>
              ) : (
                "Sem observações de fila (exibido como indisponível)."
              )}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button className={btn.secondary} onClick={() => setObserving(a)}>
                Registrar observação
              </button>
              {isAdmin && (
                <button className={btn.secondary} onClick={() => setEditing(a)}>
                  Editar / validar
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

const num = (v: number | null, unit: string) => (v === null || v === undefined ? "—" : `${Math.round(v)} ${unit}`);
const round = (v: number) => Math.round(v * 1e6) / 1e6;

function AccessForm({ access, onCancel, onSaved }: { access: AdminAccess | null; onCancel: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    slug: access?.slug ?? "",
    name: access?.name ?? "",
    description: access?.description ?? "",
    direction: access?.direction ?? "to_brazil",
    entryBearing: access?.entryBearing?.toString() ?? "",
    status: access?.status ?? "pending_validation",
    lastVerifiedAt: isoToLocalInput(access?.lastVerifiedAt),
    notes: access?.notes ?? "",
  });
  const [entry, setEntry] = useState<LngLat | null>(access?.entryPoint ?? null);
  const [bridge, setBridge] = useState<LngLat | null>(access?.bridgePoint ?? null);
  const [picking, setPicking] = useState<"entry" | "bridge">("entry");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fe, setFe] = useState<Record<string, string>>({});
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));

  const markers = useMemo<AdminMarker[]>(() => {
    const m: AdminMarker[] = [];
    if (entry) m.push({ id: "entry", coord: entry, label: "Entrada", color: "#0f766e" });
    if (bridge) m.push({ id: "bridge", coord: bridge, label: "Ponte/aduana", color: "#7c3aed" });
    return m;
  }, [entry, bridge]);
  const fit = useMemo(() => (access ? [access.entryPoint, access.bridgePoint] : undefined), [access]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!entry || !bridge) {
      setError("Marque no mapa o ponto de entrada e o ponto da ponte/aduana.");
      return;
    }
    setBusy(true);
    setError(null);
    setFe({});
    try {
      await adminFetch(access ? `/api/admin/accesses/${access.id}` : "/api/admin/accesses", {
        method: access ? "PUT" : "POST",
        json: {
          slug: f.slug,
          name: f.name,
          description: f.description || null,
          direction: f.direction,
          entryPoint: entry,
          entryBearing: f.entryBearing === "" ? null : Number(f.entryBearing),
          bridgePoint: bridge,
          status: f.status,
          lastVerifiedAt: localInputToIso(f.lastVerifiedAt),
          notes: f.notes || null,
        },
      });
      onSaved();
    } catch (err) {
      setBusy(false);
      if (err instanceof AdminApiError) {
        setFe(err.fieldErrors());
        setError(err.details.length ? "Revise os campos destacados." : err.message);
      } else setError(errorMessage(err));
    }
  }

  return (
    <Card className="space-y-3">
      <form onSubmit={save} className="space-y-3">
        <h2 className="font-semibold">{access ? `Editar: ${access.name}` : "Novo acesso"}</h2>
        {error && <Alert tone="error">{error}</Alert>}
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-2">
            <div className="flex gap-2">
              <button
                type="button"
                className={picking === "entry" ? btn.primary : btn.secondary}
                onClick={() => setPicking("entry")}
              >
                Marcar entrada
              </button>
              <button
                type="button"
                className={picking === "bridge" ? btn.primary : btn.secondary}
                onClick={() => setPicking("bridge")}
              >
                Marcar ponte/aduana
              </button>
            </div>
            <AdminMap
              className="h-80"
              markers={markers}
              fitTo={fit}
              onMapClick={(p) => {
                const r: LngLat = [round(p[0]), round(p[1])];
                if (picking === "entry") setEntry(r);
                else setBridge(r);
              }}
            />
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Entrada: {entry ? `${entry[1].toFixed(5)}, ${entry[0].toFixed(5)}` : "—"} · Ponte:{" "}
              {bridge ? `${bridge[1].toFixed(5)}, ${bridge[0].toFixed(5)}` : "—"}. A rota termina no ponto de entrada (ou no final
              da fila, quando houver observação recente).
            </p>
            {(fe.entryPoint || fe.bridgePoint) && <Alert tone="error">{fe.entryPoint ?? fe.bridgePoint}</Alert>}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nome" error={fe.name}>
              <input className={inputCls} value={f.name} onChange={(e) => set("name", e.target.value)} required />
            </Field>
            <Field label="Identificador (slug)" hint="ex.: acesso-principal" error={fe.slug}>
              <input className={inputCls} value={f.slug} onChange={(e) => set("slug", e.target.value)} required />
            </Field>
            <Field label="Sentido" error={fe.direction}>
              <select className={inputCls} value={f.direction} onChange={(e) => set("direction", e.target.value)}>
                <option value="to_brazil">Para o Brasil</option>
                <option value="to_paraguay">Para o Paraguai</option>
              </select>
            </Field>
            <Field label="Rumo de chegada (°)" hint="Opcional, 0–359. Força chegar no sentido certo." error={fe.entryBearing}>
              <input
                type="number"
                min={0}
                max={359}
                className={inputCls}
                value={f.entryBearing}
                onChange={(e) => set("entryBearing", e.target.value)}
              />
            </Field>
            <Field label="Status" error={fe.status}>
              <select className={inputCls} value={f.status} onChange={(e) => set("status", e.target.value)}>
                <option value="pending_validation">Pendente de validação</option>
                <option value="validated">Validado (rota operacional)</option>
                <option value="disabled">Desativado</option>
              </select>
            </Field>
            <Field label="Última verificação" error={fe.lastVerifiedAt}>
              <input
                type="datetime-local"
                className={inputCls}
                value={f.lastVerifiedAt}
                onChange={(e) => set("lastVerifiedAt", e.target.value)}
              />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Descrição" error={fe.description}>
                <textarea className={inputCls} rows={2} value={f.description} onChange={(e) => set("description", e.target.value)} />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="Notas internas" error={fe.notes}>
                <textarea className={inputCls} rows={2} value={f.notes} onChange={(e) => set("notes", e.target.value)} />
              </Field>
            </div>
            {f.status === "validated" && (
              <div className="sm:col-span-2">
                <Alert tone="warn">
                  Validar significa que o acesso e os sentidos de circulação foram conferidos em campo. Ele passará a ser
                  oferecido como rota ao público.
                </Alert>
              </div>
            )}
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className={btn.secondary} onClick={onCancel}>
            Cancelar
          </button>
          <button type="submit" className={btn.primary} disabled={busy}>
            {busy ? <Spinner /> : null} Salvar acesso
          </button>
        </div>
      </form>
    </Card>
  );
}

function ObservationForm({ access, onCancel, onSaved }: { access: AdminAccess; onCancel: () => void; onSaved: () => void }) {
  const [queueEnd, setQueueEnd] = useState<LngLat | null>(null);
  const [f, setF] = useState({
    queueEndBearing: "",
    lengthM: "",
    waitMinutes: "",
    crossingMinutes: "",
    quality: "real",
    source: "",
    observedAt: isoToLocalInput(new Date().toISOString()),
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fe, setFe] = useState<Record<string, string>>({});
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  const n = (v: string) => (v === "" ? null : Number(v));

  const markers = useMemo<AdminMarker[]>(() => {
    const m: AdminMarker[] = [{ id: "entry", coord: access.entryPoint, label: "Entrada", color: "#0f766e" }];
    if (queueEnd) m.push({ id: "q", coord: queueEnd, label: "Final da fila", color: "#dc2626" });
    return m;
  }, [access, queueEnd]);
  const fit = useMemo(() => [access.entryPoint, access.bridgePoint], [access]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFe({});
    try {
      await adminFetch(`/api/admin/accesses/${access.id}/observations`, {
        method: "POST",
        json: {
          queueEnd,
          queueEndBearing: n(f.queueEndBearing),
          lengthM: n(f.lengthM),
          waitMinutes: n(f.waitMinutes),
          crossingMinutes: n(f.crossingMinutes),
          quality: f.quality,
          source: f.source,
          observedAt: localInputToIso(f.observedAt),
        },
      });
      onSaved();
    } catch (err) {
      setBusy(false);
      if (err instanceof AdminApiError) {
        setFe(err.fieldErrors());
        setError(err.details.length ? err.details.map((d) => d.message).join(" ") : err.message);
      } else setError(errorMessage(err));
    }
  }

  return (
    <Card className="space-y-3">
      <form onSubmit={save} className="space-y-3">
        <h2 className="font-semibold">Observação de fila — {access.name}</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Observações valem por 30 minutos; depois o app volta a mostrar “indisponível”.
        </p>
        {error && <Alert tone="error">{error}</Alert>}
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-2">
            <AdminMap className="h-72" markers={markers} fitTo={fit} onMapClick={(p) => setQueueEnd([round(p[0]), round(p[1])])} />
            <div className="flex items-center gap-2 text-xs text-slate-500">
              Clique no mapa para marcar o final da fila (opcional).
              {queueEnd && (
                <button type="button" className={btn.ghost} onClick={() => setQueueEnd(null)}>
                  Remover
                </button>
              )}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Rumo do tráfego no final da fila (°)" hint="0 = norte, 90 = leste" error={fe.queueEndBearing}>
              <input type="number" min={0} max={359} className={inputCls} value={f.queueEndBearing} onChange={(e) => set("queueEndBearing", e.target.value)} />
            </Field>
            <Field label="Extensão da fila (m)" error={fe.lengthM}>
              <input type="number" min={0} className={inputCls} value={f.lengthM} onChange={(e) => set("lengthM", e.target.value)} />
            </Field>
            <Field label="Espera na fila (min)" error={fe.waitMinutes}>
              <input type="number" min={0} className={inputCls} value={f.waitMinutes} onChange={(e) => set("waitMinutes", e.target.value)} />
            </Field>
            <Field label="Travessia (min)" error={fe.crossingMinutes}>
              <input type="number" min={0} className={inputCls} value={f.crossingMinutes} onChange={(e) => set("crossingMinutes", e.target.value)} />
            </Field>
            <Field
              label="Natureza do dado"
              hint="Real = observado no local/câmera. Estimado = calculado. Simulado = só para teste (nunca exibido como real)."
              error={fe.quality}
            >
              <select className={inputCls} value={f.quality} onChange={(e) => set("quality", e.target.value)}>
                {Object.entries(QUALITY_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Fonte" hint="Quem observou / como" error={fe.source}>
              <input className={inputCls} value={f.source} onChange={(e) => set("source", e.target.value)} required minLength={2} />
            </Field>
            <Field label="Observado em" error={fe.observedAt}>
              <input type="datetime-local" className={inputCls} value={f.observedAt} onChange={(e) => set("observedAt", e.target.value)} required />
            </Field>
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className={btn.secondary} onClick={onCancel}>
            Cancelar
          </button>
          <button type="submit" className={btn.primary} disabled={busy}>
            {busy ? <Spinner /> : null} Registrar
          </button>
        </div>
      </form>
    </Card>
  );
}
