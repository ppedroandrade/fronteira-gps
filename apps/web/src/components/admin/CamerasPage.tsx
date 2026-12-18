"use client";
import { useCallback, useEffect, useState } from "react";
import { useAdminUser } from "./AdminShell";
import { AdminApiError, adminFetch, errorMessage } from "./api";
import { Alert, Badge, Card, ConfirmDialog, Field, Spinner, btn, inputCls } from "./ui";

type AuthStatus = "pending_authorization" | "authorized" | "denied" | "revoked";

interface Camera {
  id: string;
  slug: string;
  name: string;
  owner: string;
  side: "BR" | "PY";
  viewDescription: string | null;
  location: [number, number] | null;
  accessId: string | null;
  sourcePageUrl: string | null;
  termsUrl: string | null;
  termsSummary: string | null;
  cameraKind: "fixed" | "ptz" | "rotating" | "unknown";
  streamType: string;
  streamUrl: string | null;
  authorizationStatus: AuthStatus;
  authorizationRef: string | null;
  authorizationNotes: string | null;
  authorizedAt: string | null;
  authorizedByEmail: string | null;
  enabled: boolean;
  dataSourceId: string | null;
  analysisConfig: unknown;
  lastObservationAt: string | null;
}

interface Observation {
  id: string;
  windowStart: string;
  windowEnd: string;
  vehiclesToBrazil: number;
  vehiclesToParaguay: number;
  stoppedVehicles: number;
  queueLengthM: number | null;
  queueOccupancy: number | null;
  confidence: number;
  detector: string;
  frozen: boolean;
  quality: string;
}

const AUTH_LABEL: Record<AuthStatus, { label: string; cls: string }> = {
  pending_authorization: { label: "Pendente de autorização", cls: "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200" },
  authorized: { label: "Autorizada", cls: "bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200" },
  denied: { label: "Negada", cls: "bg-red-100 text-red-900 dark:bg-red-500/20 dark:text-red-200" },
  revoked: { label: "Revogada", cls: "bg-slate-200 text-slate-800 dark:bg-white/10 dark:text-slate-200" },
};
const KIND_LABEL = { fixed: "Fixa", ptz: "PTZ (move)", rotating: "Rotativa", unknown: "Não informado" } as const;
const STREAM_TYPES = ["hls", "rtsp", "mjpeg", "http_image", "youtube", "file", "unknown"];

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Asuncion" }) : "—");

const EXAMPLE_CONFIG = JSON.stringify(
  {
    countingLine: [
      [0.1, 0.55],
      [0.9, 0.55],
    ],
    inDirection: "to_brazil",
    queueLane: [
      [0.5, 0.95],
      [0.5, 0.1],
    ],
    queueLaneLengthM: 250,
  },
  null,
  2,
);

export function CamerasPage() {
  const user = useAdminUser();
  const [cameras, setCameras] = useState<Camera[] | null>(null);
  const [selected, setSelected] = useState<string | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await adminFetch<{ cameras: Camera[] }>("/api/admin/cameras");
      setCameras(r.cameras);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Câmeras</h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Fontes de imagem para contagem de veículos e estimativa de fila. Nada de rostos ou placas.
          </p>
        </div>
        <button className={btn.primary} onClick={() => setSelected("new")} data-testid="new-camera">
          Cadastrar fonte
        </button>
      </div>

      <Alert tone="warn">
        Só uma fonte <strong>autorizada por escrito pelo dono</strong> pode ter o endereço do stream cadastrado e ser
        analisada. Fontes pendentes, negadas ou revogadas nunca são capturadas, mesmo que a página seja pública.
      </Alert>
      {error && <Alert tone="error">{error}</Alert>}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <Card className="p-0">
          {!cameras ? (
            <div className="p-6">
              <Spinner />
            </div>
          ) : cameras.length === 0 ? (
            <p className="p-4 text-sm text-slate-500">Nenhuma fonte cadastrada.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-ink-700" data-testid="camera-list">
              {cameras.map((c) => (
                <li key={c.id}>
                  <button
                    className={`w-full px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-ink-700 ${selected === c.id ? "bg-brand-50 dark:bg-brand-700/20" : ""}`}
                    onClick={() => setSelected(c.id)}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{c.name}</span>
                      <Badge className={AUTH_LABEL[c.authorizationStatus].cls}>{AUTH_LABEL[c.authorizationStatus].label}</Badge>
                      {c.enabled ? (
                        <Badge className="bg-brand-100 text-brand-800 dark:bg-brand-500/20 dark:text-brand-200">Em análise</Badge>
                      ) : (
                        <Badge className="bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300">Desabilitada</Badge>
                      )}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {c.owner} · lado {c.side} · {KIND_LABEL[c.cameraKind]} · última observação {fmt(c.lastObservationAt)}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {selected && (
          <CameraEditor
            key={selected}
            id={selected === "new" ? null : selected}
            isAdmin={user?.role === "admin"}
            onSaved={(id) => {
              void load();
              setSelected(id);
            }}
            onDeleted={() => {
              setSelected(null);
              void load();
            }}
          />
        )}
      </div>
    </div>
  );
}

interface FormState {
  slug: string;
  name: string;
  owner: string;
  side: "BR" | "PY";
  viewDescription: string;
  lng: string;
  lat: string;
  accessId: string;
  sourcePageUrl: string;
  termsUrl: string;
  termsSummary: string;
  cameraKind: Camera["cameraKind"];
  streamType: string;
  streamUrl: string;
  dataSourceId: string;
  analysisConfig: string;
}

const emptyForm: FormState = {
  slug: "",
  name: "",
  owner: "",
  side: "BR",
  viewDescription: "",
  lng: "",
  lat: "",
  accessId: "",
  sourcePageUrl: "",
  termsUrl: "",
  termsSummary: "",
  cameraKind: "unknown",
  streamType: "unknown",
  streamUrl: "",
  dataSourceId: "",
  analysisConfig: "",
};

const toForm = (c: Camera): FormState => ({
  slug: c.slug,
  name: c.name,
  owner: c.owner,
  side: c.side,
  viewDescription: c.viewDescription ?? "",
  lng: c.location ? String(c.location[0]) : "",
  lat: c.location ? String(c.location[1]) : "",
  accessId: c.accessId ?? "",
  sourcePageUrl: c.sourcePageUrl ?? "",
  termsUrl: c.termsUrl ?? "",
  termsSummary: c.termsSummary ?? "",
  cameraKind: c.cameraKind,
  streamType: c.streamType,
  streamUrl: c.streamUrl ?? "",
  dataSourceId: c.dataSourceId ?? "",
  analysisConfig: c.analysisConfig ? JSON.stringify(c.analysisConfig, null, 2) : "",
});

function CameraEditor({
  id,
  isAdmin,
  onSaved,
  onDeleted,
}: {
  id: string | null;
  isAdmin: boolean;
  onSaved: (id: string) => void;
  onDeleted: () => void;
}) {
  const [camera, setCamera] = useState<Camera | null>(null);
  const [observations, setObservations] = useState<Observation[]>([]);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [accesses, setAccesses] = useState<{ id: string; name: string }[]>([]);
  const [sources, setSources] = useState<{ id: string; name: string; active: boolean }[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ tone: "error" | "ok" | "warn"; text: string; reasons?: string[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [auth, setAuth] = useState<{ status: AuthStatus; ref: string; notes: string }>({
    status: "pending_authorization",
    ref: "",
    notes: "",
  });

  const apply = useCallback((c: Camera, obs?: Observation[]) => {
    setCamera(c);
    setForm(toForm(c));
    setAuth({ status: c.authorizationStatus, ref: c.authorizationRef ?? "", notes: c.authorizationNotes ?? "" });
    if (obs) setObservations(obs);
  }, []);

  useEffect(() => {
    adminFetch<{ accesses: { id: string; name: string }[] }>("/api/admin/accesses")
      .then((r) => setAccesses(r.accesses))
      .catch(() => {});
    adminFetch<{ sources: { id: string; name: string; active: boolean }[] }>("/api/admin/data-sources")
      .then((r) => setSources(r.sources))
      .catch(() => {});
    if (id) {
      adminFetch<{ camera: Camera; observations: Observation[] }>(`/api/admin/cameras/${id}`)
        .then((r) => apply(r.camera, r.observations))
        .catch((e) => setMsg({ tone: "error", text: errorMessage(e) }));
    }
  }, [id, apply]);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));
  const authorized = camera?.authorizationStatus === "authorized";

  function buildBody(): Record<string, unknown> | null {
    let analysisConfig: unknown = null;
    if (form.analysisConfig.trim()) {
      try {
        analysisConfig = JSON.parse(form.analysisConfig);
      } catch {
        setFieldErrors({ analysisConfig: "JSON inválido" });
        return null;
      }
    }
    const hasLoc = form.lng.trim() && form.lat.trim();
    const body: Record<string, unknown> = {
      slug: form.slug.trim(),
      name: form.name,
      owner: form.owner,
      side: form.side,
      viewDescription: form.viewDescription,
      location: hasLoc ? [Number(form.lng), Number(form.lat)] : null,
      accessId: form.accessId || null,
      sourcePageUrl: form.sourcePageUrl,
      termsUrl: form.termsUrl,
      termsSummary: form.termsSummary,
      cameraKind: form.cameraKind,
      streamType: form.streamType,
      dataSourceId: form.dataSourceId || null,
      analysisConfig,
    };
    // Endereço do stream só é enviado para fonte autorizada.
    if (authorized) body.streamUrl = form.streamUrl;
    return body;
  }

  async function save() {
    const body = buildBody();
    if (!body) return;
    setBusy(true);
    setMsg(null);
    setFieldErrors({});
    try {
      const r = id
        ? await adminFetch<{ camera: Camera }>(`/api/admin/cameras/${id}`, { method: "PATCH", json: body })
        : await adminFetch<{ camera: Camera }>("/api/admin/cameras", { method: "POST", json: body });
      apply(r.camera);
      setMsg({
        tone: "ok",
        text: camera?.enabled && !r.camera.enabled ? "Salvo. A análise foi desabilitada porque o stream ou a configuração mudou." : "Salvo.",
      });
      onSaved(r.camera.id);
    } catch (e) {
      if (e instanceof AdminApiError) setFieldErrors(e.fieldErrors());
      setMsg({ tone: "error", text: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  }

  async function saveAuthorization() {
    if (!id) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await adminFetch<{ camera: Camera }>(`/api/admin/cameras/${id}/authorization`, { method: "POST", json: auth });
      apply(r.camera);
      setMsg({ tone: "ok", text: "Situação da autorização registrada." });
      onSaved(id);
    } catch (e) {
      setMsg({ tone: "error", text: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  }

  async function toggleEnabled(enabled: boolean) {
    if (!id) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await adminFetch<{ camera: Camera }>(`/api/admin/cameras/${id}/enabled`, { method: "POST", json: { enabled } });
      apply(r.camera);
      setMsg({ tone: "ok", text: enabled ? "Análise habilitada." : "Análise desabilitada." });
      onSaved(id);
    } catch (e) {
      const reasons =
        e instanceof AdminApiError && e.raw && typeof e.raw === "object" && Array.isArray((e.raw as { reasons?: unknown }).reasons)
          ? ((e.raw as { reasons: string[] }).reasons)
          : undefined;
      setMsg({ tone: "error", text: errorMessage(e), reasons });
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!id) return;
    setBusy(true);
    try {
      await adminFetch(`/api/admin/cameras/${id}`, { method: "DELETE" });
      onDeleted();
    } catch (e) {
      setMsg({ tone: "error", text: errorMessage(e) });
    } finally {
      setBusy(false);
      setConfirmDelete(false);
    }
  }

  if (id && !camera && !msg) {
    return (
      <Card>
        <Spinner />
      </Card>
    );
  }

  return (
    <div className="space-y-4" data-testid="camera-editor">
      {msg && (
        <Alert tone={msg.tone}>
          {msg.text}
          {msg.reasons && (
            <ul className="mt-1 list-disc pl-5" data-testid="enable-reasons">
              {msg.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          )}
        </Alert>
      )}

      {camera && (
        <Card className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Autorização e análise</h2>
            <Badge className={AUTH_LABEL[camera.authorizationStatus].cls}>{AUTH_LABEL[camera.authorizationStatus].label}</Badge>
          </div>
          {camera.authorizationStatus !== "authorized" && (
            <Alert tone="warn">
              Esta fonte não pode ser capturada. Registre aqui a autorização por escrito do dono ({camera.owner}) antes de
              cadastrar o stream.
            </Alert>
          )}
          {camera.authorizedAt && (
            <p className="text-xs text-slate-500">
              Autorizada em {fmt(camera.authorizedAt)} por {camera.authorizedByEmail ?? "—"}
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Situação">
              <select
                className={inputCls}
                value={auth.status}
                disabled={!isAdmin}
                onChange={(e) => setAuth((a) => ({ ...a, status: e.target.value as AuthStatus }))}
                data-testid="auth-status"
              >
                {(Object.keys(AUTH_LABEL) as AuthStatus[]).map((s) => (
                  <option key={s} value={s}>
                    {AUTH_LABEL[s].label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Referência da autorização" hint="Documento, e-mail ou contrato do dono.">
              <input
                className={inputCls}
                value={auth.ref}
                disabled={!isAdmin}
                onChange={(e) => setAuth((a) => ({ ...a, ref: e.target.value }))}
              />
            </Field>
          </div>
          <Field label="Observações da autorização">
            <textarea
              className={inputCls}
              rows={2}
              value={auth.notes}
              disabled={!isAdmin}
              onChange={(e) => setAuth((a) => ({ ...a, notes: e.target.value }))}
            />
          </Field>
          <div className="flex flex-wrap gap-2">
            {isAdmin ? (
              <button className={btn.secondary} disabled={busy} onClick={saveAuthorization}>
                Registrar situação
              </button>
            ) : (
              <span className="text-xs text-slate-500">Somente admin registra autorização.</span>
            )}
            {camera.enabled ? (
              <button className={btn.danger} disabled={busy} onClick={() => toggleEnabled(false)} data-testid="disable-camera">
                Desabilitar análise
              </button>
            ) : (
              <button className={btn.primary} disabled={busy || !isAdmin} onClick={() => toggleEnabled(true)} data-testid="enable-camera">
                Habilitar análise
              </button>
            )}
          </div>
        </Card>
      )}

      <Card className="space-y-3">
        <h2 className="font-semibold">{id ? "Dados da fonte" : "Nova fonte (nasce pendente de autorização)"}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Identificador" error={fieldErrors.slug} hint="letras minúsculas, números e hífens">
            <input className={inputCls} value={form.slug} onChange={(e) => set("slug", e.target.value)} />
          </Field>
          <Field label="Nome" error={fieldErrors.name}>
            <input className={inputCls} value={form.name} onChange={(e) => set("name", e.target.value)} />
          </Field>
          <Field label="Dono da câmera" error={fieldErrors.owner}>
            <input className={inputCls} value={form.owner} onChange={(e) => set("owner", e.target.value)} />
          </Field>
          <Field label="Lado">
            <select className={inputCls} value={form.side} onChange={(e) => set("side", e.target.value as "BR" | "PY")}>
              <option value="BR">Brasil</option>
              <option value="PY">Paraguai</option>
            </select>
          </Field>
          <Field label="Tipo de câmera">
            <select className={inputCls} value={form.cameraKind} onChange={(e) => set("cameraKind", e.target.value as Camera["cameraKind"])}>
              {Object.entries(KIND_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Acesso relacionado" hint="A fila estimada vai para este acesso.">
            <select className={inputCls} value={form.accessId} onChange={(e) => set("accessId", e.target.value)}>
              <option value="">— nenhum —</option>
              {accesses.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="O que a câmera mostra">
          <input className={inputCls} value={form.viewDescription} onChange={(e) => set("viewDescription", e.target.value)} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Página pública onde aparece" error={fieldErrors.sourcePageUrl}>
            <input className={inputCls} value={form.sourcePageUrl} onChange={(e) => set("sourcePageUrl", e.target.value)} />
          </Field>
          <Field label="Termos de uso" error={fieldErrors.termsUrl}>
            <input className={inputCls} value={form.termsUrl} onChange={(e) => set("termsUrl", e.target.value)} />
          </Field>
        </div>
        <Field label="Resumo dos termos">
          <textarea className={inputCls} rows={2} value={form.termsSummary} onChange={(e) => set("termsSummary", e.target.value)} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Longitude (aprox.)" error={fieldErrors.location}>
            <input className={inputCls} value={form.lng} onChange={(e) => set("lng", e.target.value)} />
          </Field>
          <Field label="Latitude (aprox.)">
            <input className={inputCls} value={form.lat} onChange={(e) => set("lat", e.target.value)} />
          </Field>
        </div>

        <div className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-ink-600">
          <h3 className="text-sm font-semibold">Stream e análise</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Tipo de stream">
              <select className={inputCls} value={form.streamType} onChange={(e) => set("streamType", e.target.value)}>
                {STREAM_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Fonte de dados (serviço de visão)" hint="Crie com pnpm source:create">
              <select className={inputCls} value={form.dataSourceId} onChange={(e) => set("dataSourceId", e.target.value)}>
                <option value="">— nenhuma —</option>
                {sources.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                    {s.active ? "" : " (inativa)"}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field
            label="Endereço do stream"
            error={fieldErrors.streamUrl}
            hint={authorized ? "Só o endereço fornecido ou autorizado pelo dono." : "Bloqueado até a autorização do dono ser registrada."}
          >
            <input
              className={inputCls}
              value={form.streamUrl}
              disabled={!authorized}
              onChange={(e) => set("streamUrl", e.target.value)}
              data-testid="stream-url"
            />
          </Field>
          <Field
            label="Configuração da análise (JSON)"
            error={fieldErrors.analysisConfig}
            hint="Coordenadas de 0 a 1 na imagem. countingLine = linha de contagem; inDirection = sentido de quem cruza da esquerda para a direita do vetor; queueLane = faixa da fila (do acesso para trás); queueLaneLengthM = metros que a faixa representa."
          >
            <textarea
              className={`${inputCls} font-mono text-xs`}
              rows={8}
              value={form.analysisConfig}
              placeholder={EXAMPLE_CONFIG}
              onChange={(e) => set("analysisConfig", e.target.value)}
            />
          </Field>
        </div>

        <div className="flex flex-wrap gap-2">
          <button className={btn.primary} disabled={busy} onClick={save} data-testid="save-camera">
            Salvar
          </button>
          {id && isAdmin && (
            <button className={btn.secondary} disabled={busy} onClick={() => setConfirmDelete(true)}>
              Excluir
            </button>
          )}
        </div>
      </Card>

      {camera && (
        <Card>
          <h2 className="mb-2 font-semibold">Observações recentes</h2>
          {observations.length === 0 ? (
            <p className="text-sm text-slate-500">Nenhuma observação recebida.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-500">
                  <tr>
                    <th className="py-1 pr-2">Janela</th>
                    <th className="pr-2">→ BR</th>
                    <th className="pr-2">→ PY</th>
                    <th className="pr-2">Parados</th>
                    <th className="pr-2">Fila (m)</th>
                    <th className="pr-2">Confiança</th>
                    <th className="pr-2">Qualidade</th>
                  </tr>
                </thead>
                <tbody>
                  {observations.map((o) => (
                    <tr key={o.id} className="border-t border-slate-100 dark:border-ink-700">
                      <td className="py-1 pr-2">{fmt(o.windowEnd)}</td>
                      <td className="pr-2">{o.vehiclesToBrazil}</td>
                      <td className="pr-2">{o.vehiclesToParaguay}</td>
                      <td className="pr-2">{o.stoppedVehicles}</td>
                      <td className="pr-2">{o.queueLengthM === null ? "—" : Math.round(o.queueLengthM)}</td>
                      <td className="pr-2">{Math.round(o.confidence * 100)}%</td>
                      <td className="pr-2">
                        {o.quality === "simulated" ? "simulado" : "estimado"}
                        {o.frozen ? " · imagem congelada" : ""} · {o.detector}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      <ConfirmDialog
        open={confirmDelete}
        title="Excluir fonte de câmera?"
        body="As observações desta câmera também serão apagadas."
        confirmLabel="Excluir"
        onConfirm={remove}
        onCancel={() => setConfirmDelete(false)}
        busy={busy}
      />
    </div>
  );
}
