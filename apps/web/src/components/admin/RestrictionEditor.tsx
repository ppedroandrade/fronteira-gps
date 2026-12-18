"use client";
import type { LngLat } from "@fronteira/core";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { AdminApiError, adminFetch, errorMessage } from "./api";
import { AdminMap, type AdminMarker } from "./AdminMap";
import { DAY_SHORT, isoToLocalInput, localInputToIso, REPORT_TYPE_LABEL, SOURCE_LABEL } from "./labels";
import type { AdminRestriction, MatchPreview } from "./types";
import { Alert, btn, Card, Field, inputCls, Spinner } from "./ui";

type RType = "closure" | "one_way" | "turn_ban";
type Dir = "both" | "forward" | "backward";

interface FormState {
  title: string;
  description: string;
  roadName: string;
  type: RType;
  direction: Dir;
  daysOfWeek: number[];
  startTime: string;
  endTime: string;
  validFrom: string;
  validUntil: string;
  timezone: string;
  status: "active" | "inactive" | "pending_review";
  sourceType: string;
  sourceDetail: string;
  lastVerifiedAt: string;
}

const EMPTY: FormState = {
  title: "",
  description: "",
  roadName: "",
  type: "closure",
  direction: "both",
  daysOfWeek: [],
  startTime: "",
  endTime: "",
  validFrom: "",
  validUntil: "",
  timezone: "America/Asuncion",
  status: "pending_review",
  sourceType: "field_verification",
  sourceDetail: "",
  lastVerifiedAt: "",
};

const TYPE_HELP: Record<RType, string> = {
  closure:
    "Bloqueio: clique ao longo do trecho fechado (2 ou mais pontos). Depois escolha qual sentido está fechado em relação à ordem do desenho.",
  one_way:
    "Sentido único: desenhe NO SENTIDO PERMITIDO (do ponto 1 para o último). O sentido contrário fica proibido.",
  turn_ban:
    "Conversão proibida: exatamente 3 cliques — (1) na via de origem, antes da esquina; (2) no centro da interseção; (3) na via de destino proibida.",
};

export interface ReportPrefill {
  reportId: string;
  location: LngLat;
  reportType: string | null;
}

export function RestrictionEditor({ id, fromReport }: { id?: string; fromReport?: ReportPrefill }) {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(() =>
    fromReport
      ? {
          ...EMPTY,
          title: `Relato: ${REPORT_TYPE_LABEL[fromReport.reportType ?? ""] ?? "ocorrência"}`,
          sourceType: "user_report",
          sourceDetail: `Relato ${fromReport.reportId}`,
        }
      : EMPTY,
  );
  const [geometry, setGeometry] = useState<LngLat[]>([]);
  const [loading, setLoading] = useState(!!id);
  const [initialFit, setInitialFit] = useState<LngLat[] | undefined>(fromReport ? [fromReport.location] : undefined);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<MatchPreview | null>(null);
  const [previewState, setPreviewState] = useState<"idle" | "loading" | "graph_unavailable" | "error">("idle");
  const [previewError, setPreviewError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    adminFetch<{ restriction: AdminRestriction }>(`/api/admin/restrictions/${id}`)
      .then(({ restriction: r }) => {
        setForm({
          title: r.title,
          description: r.description ?? "",
          roadName: r.roadName ?? "",
          type: r.type,
          direction: r.direction,
          daysOfWeek: r.daysOfWeek,
          startTime: r.startTime ?? "",
          endTime: r.endTime ?? "",
          validFrom: isoToLocalInput(r.validFrom),
          validUntil: isoToLocalInput(r.validUntil),
          timezone: r.timezone,
          status: r.status,
          sourceType: r.sourceType,
          sourceDetail: r.sourceDetail ?? "",
          lastVerifiedAt: isoToLocalInput(r.lastVerifiedAt),
        });
        setGeometry(r.geometry);
        setInitialFit(r.geometry);
      })
      .catch((e) => setError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, [id]);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));
  const effectiveDirection: Dir = form.type === "one_way" ? "forward" : form.direction;
  const minPoints = form.type === "turn_ban" ? 3 : 2;
  const geometryReady = geometry.length >= minPoints && (form.type !== "turn_ban" || geometry.length === 3);

  // Pré-visualização da associação à malha (debounce).
  const reqSeq = useRef(0);
  useEffect(() => {
    if (!geometryReady) {
      setPreview(null);
      setPreviewState("idle");
      return;
    }
    const seq = ++reqSeq.current;
    setPreviewState("loading");
    const t = setTimeout(async () => {
      try {
        const p = await adminFetch<MatchPreview>("/api/admin/match-preview", {
          method: "POST",
          json: { type: form.type, direction: effectiveDirection, geometry },
        });
        if (seq !== reqSeq.current) return;
        setPreview(p);
        setPreviewState("idle");
      } catch (e) {
        if (seq !== reqSeq.current) return;
        setPreview(null);
        if (e instanceof AdminApiError && e.code === "graph_unavailable") setPreviewState("graph_unavailable");
        else {
          setPreviewState("error");
          setPreviewError(errorMessage(e));
        }
      }
    }, 400);
    return () => clearTimeout(t);
  }, [geometry, form.type, effectiveDirection, geometryReady]);

  function onMapClick(p: LngLat) {
    setGeometry((g) => {
      if (form.type === "turn_ban" && g.length >= 3) return g;
      if (g.length >= 200) return g;
      return [...g, [round(p[0]), round(p[1])]];
    });
  }

  function changeType(t: RType) {
    set("type", t);
    if (t === "one_way") set("direction", "forward");
    if (t === "turn_ban" && geometry.length > 3) setGeometry((g) => g.slice(0, 3));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setFieldErrors({});
    const payload = {
      title: form.title,
      description: form.description || null,
      roadName: form.roadName || null,
      type: form.type,
      geometry,
      direction: effectiveDirection,
      daysOfWeek: form.daysOfWeek,
      startTime: form.startTime || null,
      endTime: form.endTime || null,
      validFrom: localInputToIso(form.validFrom),
      validUntil: localInputToIso(form.validUntil),
      timezone: form.timezone || "America/Asuncion",
      status: form.status,
      sourceType: form.sourceType,
      sourceDetail: form.sourceDetail || null,
      lastVerifiedAt: localInputToIso(form.lastVerifiedAt),
    };
    try {
      const res = await adminFetch<{ restriction: AdminRestriction }>(
        id ? `/api/admin/restrictions/${id}` : "/api/admin/restrictions",
        { method: id ? "PUT" : "POST", json: payload },
      );
      if (fromReport && !id) {
        await adminFetch(`/api/admin/reports/${fromReport.reportId}/moderate`, {
          method: "POST",
          json: { action: "promote", promotedRestrictionId: res.restriction.id },
        });
        router.push("/admin/relatos");
      } else {
        router.push("/admin");
      }
      router.refresh();
    } catch (err) {
      setSaving(false);
      if (err instanceof AdminApiError) {
        setFieldErrors(err.fieldErrors());
        setError(err.details.length ? "Revise os campos destacados." : err.message);
      } else setError(errorMessage(err));
    }
  }

  const markers = useMemo<AdminMarker[]>(
    () => (fromReport ? [{ id: "report", coord: fromReport.location, label: "Relato", color: "#f59e0b" }] : []),
    [fromReport],
  );

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-slate-500">
        <Spinner /> Carregando…
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/admin" className="text-sm text-brand-600 hover:underline dark:text-brand-400">
            ← Restrições
          </Link>
          <h1 className="text-xl font-bold">{id ? "Editar restrição" : "Nova restrição"}</h1>
          {fromReport && (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              A partir de relato de usuário. Confira no local antes de ativar.
            </p>
          )}
        </div>
        <button type="submit" className={btn.primary} disabled={saving} data-testid="save-restriction">
          {saving ? <Spinner /> : null} Salvar
        </button>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="space-y-3 lg:col-span-3">
          <Card className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {(["closure", "one_way", "turn_ban"] as RType[]).map((t) => (
                <button
                  type="button"
                  key={t}
                  onClick={() => changeType(t)}
                  className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
                    form.type === t
                      ? "bg-brand-600 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-ink-700 dark:text-slate-200"
                  }`}
                >
                  {t === "closure" ? "Bloqueio" : t === "one_way" ? "Sentido único" : "Conversão proibida"}
                </button>
              ))}
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300">{TYPE_HELP[form.type]}</p>
            <AdminMap
              className="h-[55vh] min-h-80"
              testId="editor-map"
              line={geometry}
              blocked={preview?.geometry.blocked}
              turns={preview?.geometry.turns}
              markers={markers}
              onMapClick={onMapClick}
              fitTo={initialFit}
            />
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-slate-500">
                {geometry.length} ponto(s)
                {form.type === "turn_ban" ? " de 3" : ""}
              </span>
              <button type="button" className={btn.secondary} onClick={() => setGeometry((g) => g.slice(0, -1))} disabled={!geometry.length}>
                Desfazer ponto
              </button>
              <button type="button" className={btn.secondary} onClick={() => setGeometry((g) => [...g].reverse())} disabled={geometry.length < 2 || form.type === "turn_ban"}>
                Inverter sentido
              </button>
              <button type="button" className={btn.ghost} onClick={() => setGeometry([])} disabled={!geometry.length}>
                Limpar
              </button>
            </div>
            {fieldErrors.geometry && <Alert tone="error">{fieldErrors.geometry}</Alert>}
            <PreviewBox state={previewState} preview={preview} error={previewError} ready={geometryReady} />
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Legenda: ponto verde = início do desenho; setas = sentido do desenho; vermelho = trechos que serão bloqueados;
              magenta = conversão proibida.
            </p>
          </Card>
        </div>

        <div className="space-y-3 lg:col-span-2">
          <Card className="space-y-3">
            <Field label="Título" error={fieldErrors.title}>
              <input className={inputCls} value={form.title} onChange={(e) => set("title", e.target.value)} required minLength={3} maxLength={160} />
            </Field>
            <Field label="Trecho da via" hint="Ex.: Av. Monseñor Rodríguez, entre X e Y" error={fieldErrors.roadName}>
              <input className={inputCls} value={form.roadName} onChange={(e) => set("roadName", e.target.value)} maxLength={200} />
            </Field>
            <Field label="Descrição" error={fieldErrors.description}>
              <textarea className={inputCls} rows={2} value={form.description} onChange={(e) => set("description", e.target.value)} maxLength={2000} />
            </Field>
            {form.type === "closure" && (
              <Field label="Sentido fechado" error={fieldErrors.direction}>
                <select className={inputCls} value={form.direction} onChange={(e) => set("direction", e.target.value as Dir)}>
                  <option value="both">Ambos os sentidos</option>
                  <option value="forward">Só no sentido do desenho (ponto 1 → último)</option>
                  <option value="backward">Só no sentido contrário ao desenho</option>
                </select>
              </Field>
            )}
            {form.type === "one_way" && (
              <p className="text-xs text-slate-500">Sentido permitido: do ponto 1 para o último (setas no mapa).</p>
            )}
            {fieldErrors.direction && form.type !== "closure" && <Alert tone="error">{fieldErrors.direction}</Alert>}
          </Card>

          <Card className="space-y-3">
            <h2 className="text-sm font-semibold">Quando vale</h2>
            <Field label="Dias da semana" hint="Nenhum marcado = todos os dias." error={fieldErrors.daysOfWeek}>
              <div className="flex flex-wrap gap-1.5">
                {DAY_SHORT.map((d, i) => {
                  const on = form.daysOfWeek.includes(i);
                  return (
                    <button
                      type="button"
                      key={d}
                      onClick={() =>
                        set("daysOfWeek", on ? form.daysOfWeek.filter((x) => x !== i) : [...form.daysOfWeek, i].sort())
                      }
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        on ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-600 dark:bg-ink-700 dark:text-slate-300"
                      }`}
                    >
                      {d}
                    </button>
                  );
                })}
              </div>
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Início" error={fieldErrors.startTime}>
                <input type="time" className={inputCls} value={form.startTime} onChange={(e) => set("startTime", e.target.value)} />
              </Field>
              <Field label="Fim" error={fieldErrors.endTime}>
                <input type="time" className={inputCls} value={form.endTime} onChange={(e) => set("endTime", e.target.value)} />
              </Field>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Sem horário = dia inteiro. Janela que cruza a meia-noite (ex.: 22:00–06:00) pertence ao dia em que começa.
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Field label="Válida a partir de" error={fieldErrors.validFrom}>
                <input type="datetime-local" className={inputCls} value={form.validFrom} onChange={(e) => set("validFrom", e.target.value)} />
              </Field>
              <Field label="Válida até" error={fieldErrors.validUntil}>
                <input type="datetime-local" className={inputCls} value={form.validUntil} onChange={(e) => set("validUntil", e.target.value)} />
              </Field>
            </div>
            <Field label="Fuso horário" hint="Datas acima são interpretadas em UTC−3 (Asunción/Foz)." error={fieldErrors.timezone}>
              <input className={inputCls} value={form.timezone} onChange={(e) => set("timezone", e.target.value)} />
            </Field>
          </Card>

          <Card className="space-y-3">
            <h2 className="text-sm font-semibold">Fonte e publicação</h2>
            <Field label="Fonte da informação" error={fieldErrors.sourceType}>
              <select className={inputCls} value={form.sourceType} onChange={(e) => set("sourceType", e.target.value)}>
                {Object.entries(SOURCE_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Detalhe da fonte" hint="Quem verificou, documento, foto…" error={fieldErrors.sourceDetail}>
              <input className={inputCls} value={form.sourceDetail} onChange={(e) => set("sourceDetail", e.target.value)} maxLength={500} />
            </Field>
            <Field label="Última verificação" error={fieldErrors.lastVerifiedAt}>
              <div className="flex gap-2">
                <input type="datetime-local" className={inputCls} value={form.lastVerifiedAt} onChange={(e) => set("lastVerifiedAt", e.target.value)} />
                <button type="button" className={btn.secondary} onClick={() => set("lastVerifiedAt", isoToLocalInput(new Date().toISOString()))}>
                  Agora
                </button>
              </div>
            </Field>
            <Field
              label="Status"
              hint="Somente “Ativa” afeta as rotas. Use “Em revisão” enquanto não conferir em campo."
              error={fieldErrors.status}
            >
              <select className={inputCls} value={form.status} onChange={(e) => set("status", e.target.value as FormState["status"])}>
                <option value="pending_review">Em revisão</option>
                <option value="active">Ativa</option>
                <option value="inactive">Inativa</option>
              </select>
            </Field>
            {form.status === "active" && preview && !preview.matched && (
              <Alert tone="warn">
                A geometria não foi associada à malha: esta restrição ficará ativa, mas NÃO será aplicada às rotas.
              </Alert>
            )}
          </Card>
        </div>
      </div>
    </form>
  );
}

function PreviewBox({
  state,
  preview,
  error,
  ready,
}: {
  state: "idle" | "loading" | "graph_unavailable" | "error";
  preview: MatchPreview | null;
  error: string | null;
  ready: boolean;
}) {
  if (!ready) return <Alert tone="info">Desenhe a restrição no mapa para ver quais vias serão afetadas.</Alert>;
  if (state === "loading")
    return (
      <div className="flex items-center gap-2 text-sm text-slate-500">
        <Spinner /> Verificando associação à malha…
      </div>
    );
  if (state === "graph_unavailable")
    return (
      <Alert tone="warn">
        Malha viária não carregada no servidor: não é possível pré-visualizar. A restrição pode ser salva e será associada quando a
        malha for importada.
      </Alert>
    );
  if (state === "error") return <Alert tone="error">Falha na pré-visualização: {error}</Alert>;
  if (!preview) return null;
  return (
    <Alert tone={preview.matched && preview.warnings.length === 0 ? "ok" : "warn"}>
      <div className="space-y-1">
        <div className="font-semibold">
          {preview.matched ? "Associada à malha" : "Não associada à malha"} · {preview.blockedEdges} trecho(s) bloqueado(s) ·{" "}
          {preview.bannedTurns} conversão(ões) proibida(s)
        </div>
        {preview.roadNames.length > 0 && <div>Vias: {preview.roadNames.join(", ")}</div>}
        {preview.warnings.map((w) => (
          <div key={w}>⚠ {w}</div>
        ))}
      </div>
    </Alert>
  );
}

const round = (v: number) => Math.round(v * 1e6) / 1e6;
