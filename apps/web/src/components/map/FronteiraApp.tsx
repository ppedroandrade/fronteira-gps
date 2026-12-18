"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  api,
  ApiClientError,
  type CrossingDirection,
  type LngLat,
  type MetaResponse,
  type PublicReport,
} from "@/lib/api-client";
import type { Locale } from "@/lib/i18n";
import { LocaleContext, useLocaleState } from "@/lib/locale";
import { useTheme } from "@/lib/theme";
import { DirectionSheet, type PlanUiState } from "./DirectionSheet";
import { IconAlert, IconCube, IconLocate } from "./icons";
import { LegendSheet } from "./LegendSheet";
import { MapView, type MapData, type MapHandle } from "./MapView";
import { ReportDetail, ReportSheet } from "./ReportSheet";
import { StatusBanners } from "./StatusBanners";
import { TopBar } from "./TopBar";
import { metersBetween, useGeolocation } from "./useGeolocation";

const DEFAULT_CENTER: LngLat = [-54.6, -25.51];
const DEFAULT_ZOOM = 13.5;
const REFRESH_MS = 60_000;
const MOVE_REPLAN_M = 150;

const EMPTY_DATA: MapData = { restrictions: [], accesses: [], reports: [], cameras: [], traffic: [] };

export function FronteiraApp({ initialLocale }: { initialLocale: Locale }) {
  const localeState = useLocaleState(initialLocale);
  const { t } = localeState;
  const [theme, setTheme] = useTheme();
  const mapRef = useRef<MapHandle>(null);

  const [meta, setMeta] = useState<MetaResponse | null>(null);
  const [data, setData] = useState<MapData>(EMPTY_DATA);
  const [trafficAvailable, setTrafficAvailable] = useState(false);

  const [direction, setDirection] = useState<CrossingDirection | null>(null);
  const [gpsEnabled, setGpsEnabled] = useState(false);
  const { pos, status: geoStatus } = useGeolocation(gpsEnabled);
  const [manualOrigin, setManualOrigin] = useState<LngLat | null>(null);
  const origin: LngLat | null = manualOrigin ?? pos?.lngLat ?? null;
  const originKind = manualOrigin ? "manual" : pos ? "gps" : "none";

  const [planState, setPlanState] = useState<PlanUiState>({ status: "idle", plan: null, error: null });
  const [selected, setSelected] = useState(0);
  const [fitKey, setFitKey] = useState(0);
  const [follow, setFollow] = useState(false);
  const [pitch3d, setPitch3d] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportDetail, setReportDetail] = useState<PublicReport | null>(null);
  const [sheetHeight, setSheetHeight] = useState(240);
  const sheetRef = useRef<HTMLDivElement>(null);

  // Metadados (malha real/simulada/indisponível).
  useEffect(() => {
    api.meta().then(setMeta).catch(() => setMeta(null));
  }, []);

  // Camadas públicas do mapa, atualizadas a cada 60 s.
  const loadLayers = useCallback(async () => {
    const [r, a, rep, c, tr] = await Promise.allSettled([
      api.restrictions(),
      api.accesses(),
      api.reports(),
      api.cameras(),
      api.traffic(),
    ]);
    setData((prev) => ({
      restrictions: r.status === "fulfilled" ? r.value.restrictions : prev.restrictions,
      accesses: a.status === "fulfilled" ? a.value.accesses : prev.accesses,
      reports: rep.status === "fulfilled" ? rep.value.reports : prev.reports,
      cameras: c.status === "fulfilled" ? c.value.cameras : prev.cameras,
      traffic: tr.status === "fulfilled" ? tr.value.conditions : prev.traffic,
    }));
    if (tr.status === "fulfilled") setTrafficAvailable(tr.value.available);
  }, []);
  useEffect(() => {
    void loadLayers();
    const id = setInterval(() => void loadLayers(), REFRESH_MS);
    return () => clearInterval(id);
  }, [loadLayers]);

  // Cálculo de rotas.
  const latest = useRef({ origin, direction, heading: pos?.heading ?? undefined, t });
  latest.current = { origin, direction, heading: pos?.heading ?? undefined, t };
  const lastPlanOrigin = useRef<LngLat | null>(null);
  const seq = useRef(0);

  const runPlan = useCallback(async (fit: boolean) => {
    const { origin: o, direction: d, heading, t: tt } = latest.current;
    if (!o || !d) return;
    const my = ++seq.current;
    lastPlanOrigin.current = o;
    setPlanState((s) => ({ ...s, status: "loading", error: null }));
    try {
      const plan = await api.plan({ origin: o, direction: d, ...(heading !== undefined ? { heading } : {}) });
      if (my !== seq.current) return;
      setPlanState({ status: "ok", plan, error: null });
      if (fit) {
        setSelected(0);
        setFitKey((k) => k + 1);
      } else {
        setSelected((i) => (i < plan.options.length ? i : 0));
      }
    } catch (e) {
      if (my !== seq.current) return;
      let msg = tt.errorGeneric;
      if (e instanceof ApiClientError) {
        if (e.status === 422 && e.code === "outside_operation_area") msg = tt.outsideArea;
        else if (e.status === 503 && e.code === "graph_unavailable") msg = tt.graphUnavailable;
        else if (e.status === 429) msg = tt.rateLimited;
        else if (e.status === 0) msg = tt.networkError;
      }
      setPlanState((s) => ({ status: "error", plan: fit ? null : s.plan, error: msg }));
    }
  }, []);

  // Recalcula quando muda o sentido ou o ponto escolhido no mapa.
  useEffect(() => {
    if (direction && (manualOrigin || latest.current.origin)) void runPlan(true);
    else setPlanState({ status: "idle", plan: null, error: null });
  }, [direction, manualOrigin, runPlan]);

  // Com GPS: primeira posição e deslocamentos > 150 m.
  useEffect(() => {
    if (!direction || manualOrigin || !pos) return;
    const last = lastPlanOrigin.current;
    if (!last) void runPlan(true);
    else if (metersBetween(last, pos.lngLat) > MOVE_REPLAN_M) void runPlan(false);
  }, [pos, direction, manualOrigin, runPlan]);

  // Atualização periódica.
  useEffect(() => {
    if (!direction) return;
    const id = setInterval(() => void runPlan(false), REFRESH_MS);
    return () => clearInterval(id);
  }, [direction, runPlan]);

  // Altura da folha inferior (para enquadrar a rota e posicionar os botões).
  useEffect(() => {
    const el = sheetRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSheetHeight(el.getBoundingClientRect().height));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const chooseDirection = (d: CrossingDirection) => {
    lastPlanOrigin.current = null;
    setDirection(d);
    if (!manualOrigin) {
      setGpsEnabled(true);
      setFollow(true);
    }
  };

  const useMyLocation = () => {
    lastPlanOrigin.current = null;
    setManualOrigin(null);
    setGpsEnabled(true);
    setFollow(true);
    if (pos) mapRef.current?.flyTo(pos.lngLat, 15);
  };

  const onMapClick = (p: LngLat) => {
    setFollow(false);
    lastPlanOrigin.current = null;
    setManualOrigin(p);
  };

  const routes = useMemo(() => {
    const plan = planState.plan;
    if (!plan) return { selected: null, others: [] as LngLat[][] };
    const sel = plan.options[selected];
    const others: LngLat[][] = [];
    plan.options.forEach((o, i) => {
      if (i !== selected && o.route) others.push(o.route.coordinates);
    });
    for (const alt of sel?.alternatives ?? []) others.push(alt.coordinates);
    return { selected: sel?.route?.coordinates ?? null, others };
  }, [planState.plan, selected]);

  const graphAvailable = meta ? meta.graph.available : null;
  const graphKind = meta && meta.graph.available ? meta.graph.kind : (planState.plan?.graph.kind ?? null);
  const moving = (pos?.speed ?? 0) > 3;

  return (
    <LocaleContext.Provider value={localeState}>
      <main className="fixed inset-0 overflow-hidden">
        <MapView
          ref={mapRef}
          theme={theme}
          initialCenter={meta?.center ?? DEFAULT_CENTER}
          initialZoom={meta?.zoom ?? DEFAULT_ZOOM}
          data={data}
          routes={routes}
          origin={origin}
          originIsManual={originKind === "manual"}
          user={pos}
          pitch3d={pitch3d}
          follow={follow}
          fitKey={fitKey}
          bottomInset={sheetHeight}
          onMapClick={onMapClick}
          onReportClick={(id) => setReportDetail(data.reports.find((r) => r.id === id) ?? null)}
          onUserPan={() => setFollow(false)}
        />

        <TopBar theme={theme} onTheme={setTheme} onLegend={() => setLegendOpen(true)} />

        <div className="pointer-events-none absolute inset-x-3 top-[calc(env(safe-area-inset-top)+5.5rem)] z-30 space-y-2 md:right-auto md:w-[400px]">
          <div className="pointer-events-auto">
            <StatusBanners graphKind={graphKind} graphAvailable={graphAvailable} />
          </div>
        </div>

        {/* Controles flutuantes à direita, acima da folha no celular. */}
        <div
          className="absolute right-3 z-10 flex flex-col gap-2 md:!bottom-6 md:right-6"
          style={{ bottom: `calc(${sheetHeight}px + 0.75rem)` }}
        >
          <button
            type="button"
            aria-label={t.view3d}
            aria-pressed={pitch3d}
            onClick={() => setPitch3d((v) => !v)}
            className={`glass flex h-12 w-12 items-center justify-center rounded-2xl text-xs font-bold ${pitch3d ? "!bg-brand-500 text-white" : ""}`}
          >
            {pitch3d ? t.view2d : <IconCube />}
          </button>
          <button
            type="button"
            aria-label={t.recenter}
            aria-pressed={follow}
            data-testid="recenter"
            onClick={() => {
              if (pos) {
                setFollow(true);
                mapRef.current?.flyTo(pos.lngLat, 16);
              } else useMyLocation();
            }}
            className={`glass flex h-12 w-12 items-center justify-center rounded-2xl ${follow ? "text-brand-500" : ""}`}
          >
            <IconLocate />
          </button>
          <button
            type="button"
            aria-label={t.report}
            data-testid="open-report"
            onClick={() => setReportOpen(true)}
            className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-400 text-amber-950 shadow-lg ring-1 ring-black/10"
          >
            <IconAlert className="h-7 w-7" />
          </button>
        </div>

        {/* Folha inferior (celular) / painel lateral (desktop). */}
        <section
          ref={sheetRef}
          aria-label={t.chooseDirection}
          className="glass absolute inset-x-0 bottom-0 z-20 max-h-[62vh] overflow-y-auto rounded-t-[28px] px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-2 md:inset-x-auto md:bottom-4 md:left-3 md:top-[calc(env(safe-area-inset-top)+5.5rem)] md:max-h-none md:w-[400px] md:rounded-[28px] md:pt-4"
        >
          <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-black/15 md:hidden dark:bg-white/20" aria-hidden />
          <div className={graphAvailable === false || graphKind === "simulated" ? "md:pt-14" : ""}>
            <DirectionSheet
              direction={direction}
              onDirection={chooseDirection}
              onBack={() => {
                seq.current++;
                setDirection(null);
                setPlanState({ status: "idle", plan: null, error: null });
              }}
              originKind={originKind}
              geoStatus={geoStatus}
              onUseLocation={useMyLocation}
              planState={planState}
              selected={selected}
              onSelect={(i) => {
                setSelected(i);
                setFitKey((k) => k + 1);
              }}
              onRetry={() => void runPlan(true)}
            />
          </div>
        </section>

        {legendOpen && <LegendSheet onClose={() => setLegendOpen(false)} trafficAvailable={trafficAvailable} />}
        {reportOpen && (
          <ReportSheet
            onClose={() => setReportOpen(false)}
            resolveLocation={() => pos?.lngLat ?? mapRef.current?.getCenter() ?? null}
            fromGps={!!pos}
            moving={moving}
            onSent={() => void loadLayers()}
          />
        )}
        {reportDetail && (
          <ReportDetail report={reportDetail} onClose={() => setReportDetail(null)} onVoted={() => void loadLayers()} />
        )}
      </main>
    </LocaleContext.Provider>
  );
}
