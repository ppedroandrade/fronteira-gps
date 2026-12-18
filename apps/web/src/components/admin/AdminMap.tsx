"use client";
import { MAP_DEFAULT_CENTER, MAP_DEFAULT_ZOOM, type LngLat } from "@fronteira/core";
import type { GeoJSONSource, Map as MlMap } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { COLORS, MAP_STYLE_DARK, MAP_STYLE_LIGHT } from "@/lib/map-style";
import { loadMaplibre } from "@/lib/maplibre";

export interface AdminMarker {
  id: string;
  coord: LngLat;
  label: string;
  color: string;
}

export interface AdminMapProps {
  center?: LngLat;
  zoom?: number;
  /** Linha desenhada (pontos numerados na ordem). */
  line?: LngLat[];
  /** Pré-visualização: trechos bloqueados (vermelho) e conversões (magenta). */
  blocked?: LngLat[][];
  turns?: LngLat[][];
  markers?: AdminMarker[];
  onMapClick?: (p: LngLat) => void;
  /** Enquadra estas coordenadas na primeira carga. */
  fitTo?: LngLat[];
  className?: string;
  testId?: string;
  cursor?: string;
}

type Geom = { type: "LineString"; coordinates: number[][] } | { type: "Point"; coordinates: number[] };
type Feature = { type: "Feature"; properties: Record<string, unknown>; geometry: Geom };
type FC = { type: "FeatureCollection"; features: Feature[] };
const fc = (features: Feature[]): FC => ({ type: "FeatureCollection", features });
const coords = (l: readonly LngLat[]) => l.map((p) => [p[0], p[1]]);

function lineData(line: LngLat[]): FC {
  const feats: Feature[] = [];
  if (line.length >= 2) {
    feats.push({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: coords(line) } });
  }
  return fc(feats);
}
const pointsData = (line: LngLat[]): FC =>
  fc(
    line.map((p, i) => ({
      type: "Feature",
      properties: { n: String(i + 1), first: i === 0 ? 1 : 0 },
      geometry: { type: "Point", coordinates: [p[0], p[1]] },
    })),
  );
const multiData = (lines: LngLat[][]): FC =>
  fc(
    lines
      .filter((l) => l.length >= 2)
      .map((l) => ({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: coords(l) } })),
  );
const markerData = (ms: AdminMarker[]): FC =>
  fc(
    ms.map((m) => ({
      type: "Feature",
      properties: { id: m.id, label: m.label, color: m.color },
      geometry: { type: "Point", coordinates: [m.coord[0], m.coord[1]] },
    })),
  );

/** Mapa do painel: clique para desenhar/selecionar pontos; mostra pré-visualização da associação à malha. */
export function AdminMap(props: AdminMapProps) {
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const clickRef = useRef(props.onMapClick);
  const [ready, setReady] = useState(false);
  const [styleError, setStyleError] = useState(false);
  clickRef.current = props.onMapClick;

  useEffect(() => {
    let cancelled = false;
    let map: MlMap | null = null;
    (async () => {
      const maplibregl = await loadMaplibre();
      if (cancelled || !ref.current) return;
      const dark = document.documentElement.classList.contains("dark");
      let triedFallback = false;
      map = new maplibregl.Map({
        container: ref.current,
        style: dark ? MAP_STYLE_DARK : MAP_STYLE_LIGHT,
        center: (props.center ?? MAP_DEFAULT_CENTER) as [number, number],
        zoom: props.zoom ?? MAP_DEFAULT_ZOOM,
        attributionControl: { compact: true },
      });
      mapRef.current = map;
      map.addControl(new maplibregl.NavigationControl({ showCompass: true }), "top-right");
      map.on("error", (e) => {
        // Estilo escuro indisponível → tenta o claro uma vez.
        if (!map!.isStyleLoaded() && !triedFallback && dark) {
          triedFallback = true;
          map!.setStyle(MAP_STYLE_LIGHT);
          return;
        }
        if (!map!.isStyleLoaded()) setStyleError(true);
        console.warn("mapa:", e.error?.message);
      });
      map.on("click", (e) => clickRef.current?.([e.lngLat.lng, e.lngLat.lat]));
      map.on("load", () => {
        if (!map) return;
        addLayers(map);
        if (props.fitTo && props.fitTo.length > 0) {
          const b = new maplibregl.LngLatBounds(props.fitTo[0] as [number, number], props.fitTo[0] as [number, number]);
          for (const p of props.fitTo) b.extend(p as [number, number]);
          map.fitBounds(b, { padding: 60, maxZoom: 17, duration: 0 });
        }
        setReady(true);
      });
      map.on("styledata", () => {
        if (map && map.isStyleLoaded() && !map.getSource("draw-line")) addLayers(map);
      });
    })();
    return () => {
      cancelled = true;
      map?.remove();
      mapRef.current = null;
    };
    // Mapa é criado uma única vez.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const set = (id: string, data: FC) => (map.getSource(id) as GeoJSONSource | undefined)?.setData(data as unknown as Parameters<GeoJSONSource["setData"]>[0]);
    set("draw-line", lineData(props.line ?? []));
    set("draw-points", pointsData(props.line ?? []));
    set("preview-blocked", multiData(props.blocked ?? []));
    set("preview-turns", multiData(props.turns ?? []));
    set("markers", markerData(props.markers ?? []));
  }, [ready, props.line, props.blocked, props.turns, props.markers]);

  useEffect(() => {
    if (ready && props.center) mapRef.current?.easeTo({ center: props.center as [number, number] });
  }, [ready, props.center]);

  useEffect(() => {
    const c = mapRef.current?.getCanvas();
    if (c) c.style.cursor = props.cursor ?? (props.onMapClick ? "crosshair" : "");
  }, [ready, props.cursor, props.onMapClick]);

  return (
    <div className={`relative overflow-hidden rounded-xl border border-slate-200 dark:border-ink-600 ${props.className ?? "h-80"}`}>
      <div ref={ref} style={{ position: "absolute", inset: 0 }} data-testid={props.testId} />
      {styleError && (
        <div className="absolute inset-x-2 top-2 rounded-lg bg-white/90 px-3 py-2 text-xs text-slate-700 shadow dark:bg-ink-800/90 dark:text-slate-200">
          Não foi possível carregar o mapa base. Os cliques continuam funcionando.
        </div>
      )}
    </div>
  );
}

function addLayers(map: MlMap) {
  if (map.getSource("draw-line")) return;
  const empty = fc([]);
  const data = empty as unknown as Parameters<GeoJSONSource["setData"]>[0];
  map.addSource("preview-blocked", { type: "geojson", data });
  map.addSource("preview-turns", { type: "geojson", data });
  map.addSource("draw-line", { type: "geojson", data });
  map.addSource("draw-points", { type: "geojson", data });
  map.addSource("markers", { type: "geojson", data });
  map.addLayer({
    id: "preview-blocked",
    type: "line",
    source: "preview-blocked",
    layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": COLORS.blocked, "line-width": 9, "line-opacity": 0.55 },
  });
  map.addLayer({
    id: "preview-turns",
    type: "line",
    source: "preview-turns",
    layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": "#d946ef", "line-width": 8, "line-opacity": 0.7 },
  });
  map.addLayer({
    id: "draw-line",
    type: "line",
    source: "draw-line",
    layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": COLORS.route, "line-width": 4, "line-dasharray": [2, 1.5] },
  });
  // Setas indicando o sentido do desenho (depende das fontes do estilo).
  map.addLayer({
    id: "draw-arrows",
    type: "symbol",
    source: "draw-line",
    layout: {
      "symbol-placement": "line",
      "symbol-spacing": 40,
      "text-field": "▶",
      "text-size": 13,
      "text-keep-upright": false,
      "text-allow-overlap": true,
    },
    paint: { "text-color": COLORS.routeCasing, "text-halo-color": "#fff", "text-halo-width": 1.5 },
  });
  map.addLayer({
    id: "draw-points",
    type: "circle",
    source: "draw-points",
    paint: {
      "circle-radius": 10,
      "circle-color": ["case", ["==", ["get", "first"], 1], "#0f766e", COLORS.route],
      "circle-stroke-color": "#fff",
      "circle-stroke-width": 2,
    },
  });
  map.addLayer({
    id: "draw-points-label",
    type: "symbol",
    source: "draw-points",
    layout: { "text-field": ["get", "n"], "text-size": 11, "text-allow-overlap": true },
    paint: { "text-color": "#fff" },
  });
  map.addLayer({
    id: "markers",
    type: "circle",
    source: "markers",
    paint: {
      "circle-radius": 9,
      "circle-color": ["get", "color"],
      "circle-stroke-color": "#fff",
      "circle-stroke-width": 2,
    },
  });
  map.addLayer({
    id: "markers-label",
    type: "symbol",
    source: "markers",
    layout: {
      "text-field": ["get", "label"],
      "text-size": 12,
      "text-offset": [0, 1.4],
      "text-anchor": "top",
      "text-allow-overlap": true,
    },
    paint: { "text-color": "#0b1220", "text-halo-color": "#fff", "text-halo-width": 1.5 },
  });
}
