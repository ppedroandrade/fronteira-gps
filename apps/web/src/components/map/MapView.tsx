"use client";
import type { GeoJSONSource, LngLatBoundsLike, Map as MLMap } from "maplibre-gl";
import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import type {
  LngLat,
  PublicAccess,
  PublicCamera,
  PublicReport,
  PublicRestriction,
  TrafficCondition,
} from "@/lib/api-client";
import { COLORS, MAP_STYLE_DARK, MAP_STYLE_LIGHT } from "@/lib/map-style";
import { loadMaplibre } from "@/lib/maplibre";
import type { Theme } from "@/lib/theme";
import { registerIcons } from "./map-icons";
import type { GeoPosition } from "./useGeolocation";

export interface MapData {
  restrictions: PublicRestriction[];
  accesses: PublicAccess[];
  reports: PublicReport[];
  cameras: PublicCamera[];
  traffic: TrafficCondition[];
}

export interface MapRoutes {
  selected: LngLat[] | null;
  others: LngLat[][];
}

export interface MapHandle {
  getCenter(): LngLat | null;
  flyTo(center: LngLat, zoom?: number): void;
}

interface Props {
  ref?: Ref<MapHandle>;
  theme: Theme;
  initialCenter: LngLat;
  initialZoom: number;
  data: MapData;
  routes: MapRoutes;
  origin: LngLat | null;
  originIsManual: boolean;
  user: GeoPosition | null;
  pitch3d: boolean;
  follow: boolean;
  /** Muda quando a tela deve enquadrar a rota selecionada. */
  fitKey: number;
  /** Espaço inferior ocupado pela folha (px), usado no enquadramento. */
  bottomInset: number;
  onMapClick: (p: LngLat) => void;
  onReportClick: (id: string) => void;
  onUserPan: () => void;
}

/** GeoJSON mínimo (evita depender de @types/geojson diretamente). */
interface Feature {
  type: "Feature";
  properties: Record<string, unknown>;
  geometry:
    | { type: "LineString"; coordinates: number[][] }
    | { type: "Point"; coordinates: number[] }
    | { type: "Polygon"; coordinates: number[][][] };
}
interface FC {
  type: "FeatureCollection";
  features: Feature[];
}
type SourceData = Parameters<GeoJSONSource["setData"]>[0];
const fc = (features: Feature[]): FC => ({ type: "FeatureCollection", features });
const line = (coords: LngLat[], props: Record<string, unknown> = {}): Feature => ({
  type: "Feature",
  properties: props,
  geometry: { type: "LineString", coordinates: coords.map((c) => [c[0], c[1]]) },
});
const point = (c: LngLat, props: Record<string, unknown> = {}): Feature => ({
  type: "Feature",
  properties: props,
  geometry: { type: "Point", coordinates: [c[0], c[1]] },
});

function middlePoint(coords: LngLat[]): LngLat {
  return coords[Math.floor((coords.length - 1) / 2)] ?? coords[0]!;
}

/** Círculo de precisão do GPS como polígono (raio em metros). */
function accuracyCircle(c: LngLat, radiusM: number): Feature {
  const pts: number[][] = [];
  const latR = radiusM / 111_320;
  const lonR = radiusM / (111_320 * Math.cos((c[1] * Math.PI) / 180));
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    pts.push([c[0] + lonR * Math.cos(a), c[1] + latR * Math.sin(a)]);
  }
  return { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [pts] } };
}

const SOURCES = [
  "fgps-traffic",
  "fgps-restrictions",
  "fgps-restriction-points",
  "fgps-alt-routes",
  "fgps-route",
  "fgps-accesses",
  "fgps-cameras",
  "fgps-reports",
  "fgps-origin",
  "fgps-user-accuracy",
  "fgps-user",
] as const;

function addLayers(map: MLMap) {
  for (const s of SOURCES) {
    if (!map.getSource(s)) map.addSource(s, { type: "geojson", data: fc([]) as unknown as SourceData });
  }
  const add = (layer: Parameters<MLMap["addLayer"]>[0]) => {
    if (!map.getLayer(layer.id)) map.addLayer(layer);
  };
  const T = COLORS.traffic;
  add({
    id: "fgps-traffic",
    type: "line",
    source: "fgps-traffic",
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-width": ["interpolate", ["linear"], ["zoom"], 12, 3, 17, 8],
      "line-opacity": 0.85,
      "line-color": [
        "match",
        ["get", "level"],
        "fluid",
        T.fluid,
        "moderate",
        T.moderate,
        "heavy",
        T.heavy,
        "congested",
        T.congested,
        "blocked",
        T.blocked,
        T.unknown,
      ],
    },
  });
  add({
    id: "fgps-restrictions-closure",
    type: "line",
    source: "fgps-restrictions",
    filter: ["==", ["get", "type"], "closure"],
    layout: { "line-cap": "butt", "line-join": "round" },
    paint: {
      "line-color": COLORS.blocked,
      "line-width": ["interpolate", ["linear"], ["zoom"], 12, 3, 17, 9],
      "line-dasharray": [1.2, 0.8],
      "line-opacity": ["case", ["get", "inEffectNow"], 0.95, 0.35],
    },
  });
  add({
    id: "fgps-restrictions-oneway",
    type: "line",
    source: "fgps-restrictions",
    filter: ["==", ["get", "type"], "one_way"],
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": COLORS.oneWay,
      "line-width": ["interpolate", ["linear"], ["zoom"], 12, 4, 17, 12],
      "line-opacity": ["case", ["get", "inEffectNow"], 0.85, 0.3],
    },
  });
  add({
    id: "fgps-restrictions-oneway-arrows",
    type: "symbol",
    source: "fgps-restrictions",
    filter: ["all", ["==", ["get", "type"], "one_way"], ["get", "inEffectNow"]],
    layout: {
      "symbol-placement": "line",
      "symbol-spacing": 60,
      "icon-image": "fgps-arrow",
      "icon-size": ["interpolate", ["linear"], ["zoom"], 12, 0.5, 17, 1],
      "icon-allow-overlap": true,
      "icon-rotation-alignment": "map",
    },
  });
  add({
    id: "fgps-alt-routes",
    type: "line",
    source: "fgps-alt-routes",
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": COLORS.alternative,
      "line-width": ["interpolate", ["linear"], ["zoom"], 12, 3, 17, 8],
      "line-dasharray": [1.5, 1.2],
      "line-opacity": 0.85,
    },
  });
  add({
    id: "fgps-route-casing",
    type: "line",
    source: "fgps-route",
    layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": COLORS.routeCasing, "line-width": ["interpolate", ["linear"], ["zoom"], 12, 7, 17, 16] },
  });
  add({
    id: "fgps-route",
    type: "line",
    source: "fgps-route",
    layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": COLORS.route, "line-width": ["interpolate", ["linear"], ["zoom"], 12, 4, 17, 11] },
  });
  add({
    id: "fgps-restriction-points",
    type: "symbol",
    source: "fgps-restriction-points",
    layout: {
      "icon-image": ["case", ["==", ["get", "type"], "turn_ban"], "fgps-noturn", "fgps-noentry"],
      "icon-size": ["interpolate", ["linear"], ["zoom"], 12, 0.7, 17, 1.1],
      "icon-allow-overlap": true,
    },
    paint: { "icon-opacity": ["case", ["get", "inEffectNow"], 1, 0.45] },
  });
  add({
    id: "fgps-accesses",
    type: "symbol",
    source: "fgps-accesses",
    layout: {
      "icon-image": ["case", ["==", ["get", "status"], "validated"], "fgps-access", "fgps-access-pending"],
      "icon-size": 1.1,
      "icon-allow-overlap": true,
    },
  });
  add({
    id: "fgps-cameras",
    type: "symbol",
    source: "fgps-cameras",
    layout: { "icon-image": "fgps-camera", "icon-allow-overlap": true },
  });
  add({
    id: "fgps-reports",
    type: "symbol",
    source: "fgps-reports",
    layout: { "icon-image": "fgps-report", "icon-size": 1.1, "icon-allow-overlap": true },
  });
  add({
    id: "fgps-origin",
    type: "circle",
    source: "fgps-origin",
    paint: {
      "circle-radius": 8,
      "circle-color": "#ffffff",
      "circle-stroke-color": COLORS.routeCasing,
      "circle-stroke-width": 4,
    },
  });
  add({
    id: "fgps-user-accuracy",
    type: "fill",
    source: "fgps-user-accuracy",
    paint: { "fill-color": COLORS.route, "fill-opacity": 0.12 },
  });
  add({
    id: "fgps-user-halo",
    type: "circle",
    source: "fgps-user",
    paint: { "circle-radius": 13, "circle-color": COLORS.route, "circle-opacity": 0.25 },
  });
  add({
    id: "fgps-user",
    type: "circle",
    source: "fgps-user",
    paint: {
      "circle-radius": 7,
      "circle-color": COLORS.route,
      "circle-stroke-color": "#ffffff",
      "circle-stroke-width": 3,
    },
  });
  add({
    id: "fgps-user-heading",
    type: "symbol",
    source: "fgps-user",
    filter: ["has", "heading"],
    layout: {
      "icon-image": "fgps-arrow",
      "icon-size": 0.7,
      "icon-rotate": ["-", ["get", "heading"], 90],
      "icon-rotation-alignment": "map",
      "icon-offset": [22, 0],
      "icon-allow-overlap": true,
    },
  });
}

function add3dBuildings(map: MLMap) {
  try {
    const style = map.getStyle();
    if (style.layers.some((l) => l.type === "fill-extrusion")) return;
    if (!map.getSource("openmaptiles") || map.getLayer("fgps-3d-buildings")) return;
    const before = map.getLayer("fgps-traffic") ? "fgps-traffic" : undefined;
    map.addLayer(
      {
        id: "fgps-3d-buildings",
        type: "fill-extrusion",
        source: "openmaptiles",
        "source-layer": "building",
        minzoom: 14,
        paint: {
          "fill-extrusion-color": "#c9ced8",
          "fill-extrusion-height": ["coalesce", ["get", "render_height"], 6],
          "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
          "fill-extrusion-opacity": 0.6,
        },
      },
      before,
    );
  } catch {
    // Estilo sem dados de edificações: segue em 2,5D (apenas inclinação).
  }
}

export function MapView(props: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const styleUrl = useRef<string>("");
  const styleReady = useRef(false);

  useImperativeHandle(props.ref, () => ({
    getCenter() {
      const c = mapRef.current?.getCenter();
      return c ? [c.lng, c.lat] : null;
    },
    flyTo(center, zoom) {
      mapRef.current?.easeTo({ center: center as [number, number], zoom: zoom ?? mapRef.current.getZoom(), duration: 600 });
    },
  }));

  // Criação do mapa (uma vez).
  useEffect(() => {
    let disposed = false;
    let map: MLMap | null = null;
    (async () => {
      const maplibregl = await loadMaplibre();
      if (disposed || !containerRef.current) return;
      const url = latest.current.theme === "dark" ? MAP_STYLE_DARK : MAP_STYLE_LIGHT;
      styleUrl.current = url;
      const m = new maplibregl.Map({
        container: containerRef.current,
        style: url,
        center: latest.current.initialCenter as [number, number],
        zoom: latest.current.initialZoom,
        attributionControl: { compact: true },
        maxPitch: 65,
      });
      map = m;
      mapRef.current = m;
      m.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");

      m.on("style.load", () => {
        styleReady.current = true;
        registerIcons(m);
        addLayers(m);
        if (latest.current.pitch3d) add3dBuildings(m);
        syncAll(m, latest.current);
      });
      m.on("styleimagemissing", () => registerIcons(m));
      m.on("error", (ev) => {
        // Estilo escuro indisponível → volta ao claro.
        if (!styleReady.current && styleUrl.current === MAP_STYLE_DARK && MAP_STYLE_DARK !== MAP_STYLE_LIGHT) {
          console.warn("estilo escuro indisponível, usando o claro", ev.error?.message);
          styleUrl.current = MAP_STYLE_LIGHT;
          m.setStyle(MAP_STYLE_LIGHT, { diff: false });
        }
      });
      m.on("click", (e) => {
        const layers = ["fgps-reports"].filter((l) => m.getLayer(l));
        const hit = layers.length ? m.queryRenderedFeatures(e.point, { layers }) : [];
        const id = hit[0]?.properties?.id;
        if (typeof id === "string") latest.current.onReportClick(id);
        else latest.current.onMapClick([e.lngLat.lng, e.lngLat.lat]);
      });
      m.on("mouseenter", "fgps-reports", () => (m.getCanvas().style.cursor = "pointer"));
      m.on("mouseleave", "fgps-reports", () => (m.getCanvas().style.cursor = ""));
      m.on("dragstart", (e) => {
        if ((e as { originalEvent?: unknown }).originalEvent) latest.current.onUserPan();
      });
    })();
    return () => {
      disposed = true;
      map?.remove();
      mapRef.current = null;
    };
  }, []);

  // Troca de tema → troca de estilo.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const want = props.theme === "dark" ? MAP_STYLE_DARK : MAP_STYLE_LIGHT;
    if (want === styleUrl.current) return;
    styleUrl.current = want;
    styleReady.current = false;
    map.setStyle(want, { diff: false });
  }, [props.theme]);

  // Dados → fontes.
  useEffect(() => {
    const map = mapRef.current;
    if (map && styleReady.current) syncAll(map, props);
  }, [props.data, props.routes, props.origin, props.user, props.originIsManual]);

  // 2D/3D.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (props.pitch3d && styleReady.current) add3dBuildings(map);
    map.easeTo({ pitch: props.pitch3d ? 55 : 0, duration: 500 });
  }, [props.pitch3d]);

  // Seguir o usuário.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !props.follow || !props.user) return;
    map.easeTo({ center: props.user.lngLat as [number, number], duration: 500, zoom: Math.max(map.getZoom(), 15) });
  }, [props.follow, props.user]);

  // Enquadrar a rota selecionada.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || props.fitKey === 0) return;
    const pts: LngLat[] = [...(props.routes.selected ?? [])];
    if (props.origin) pts.push(props.origin);
    if (pts.length < 2) return;
    let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [x, y] of pts) {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
    const bounds: LngLatBoundsLike = [
      [minX, minY],
      [maxX, maxY],
    ];
    const wide = window.innerWidth >= 768;
    map.fitBounds(bounds, {
      padding: wide
        ? { top: 90, bottom: 60, left: 440, right: 80 }
        : { top: 90, bottom: Math.min(props.bottomInset + 30, window.innerHeight * 0.6), left: 40, right: 40 },
      maxZoom: 16.5,
      duration: 700,
    });
  }, [props.fitKey]);

  // Estilo inline: o CSS do MapLibre aplica position:relative em .maplibregl-map,
  // o que zeraria a altura de um contêiner posicionado só por classes.
  return <div ref={containerRef} style={{ position: "absolute", inset: 0 }} data-testid="map" />;
}

function setData(map: MLMap, id: string, data: FC) {
  (map.getSource(id) as GeoJSONSource | undefined)?.setData(data as unknown as SourceData);
}

function syncAll(map: MLMap, p: Props) {
  const { data, routes } = p;
  setData(
    map,
    "fgps-traffic",
    fc(data.traffic.map((c) => line(c.geometry, { level: c.level, quality: c.quality }))),
  );
  setData(
    map,
    "fgps-restrictions",
    fc(
      data.restrictions
        .filter((r) => r.type !== "turn_ban")
        .map((r) => {
          // Para sentido único, o desenho segue o sentido permitido.
          return line(r.geometry, { id: r.id, type: r.type, inEffectNow: r.inEffectNow });
        }),
    ),
  );
  setData(
    map,
    "fgps-restriction-points",
    fc(
      data.restrictions
        .filter((r) => r.type === "turn_ban" || r.type === "closure")
        .map((r) => point(middlePoint(r.geometry), { id: r.id, type: r.type, inEffectNow: r.inEffectNow })),
    ),
  );
  setData(map, "fgps-alt-routes", fc(routes.others.filter((c) => c.length > 1).map((c) => line(c))));
  setData(map, "fgps-route", fc(routes.selected && routes.selected.length > 1 ? [line(routes.selected)] : []));
  setData(
    map,
    "fgps-accesses",
    fc(data.accesses.map((a) => point(a.entryPoint, { id: a.id, status: a.status, name: a.name }))),
  );
  setData(map, "fgps-cameras", fc(data.cameras.flatMap((c) => (c.location ? [point(c.location, { id: c.id, name: c.name })] : []))));
  setData(map, "fgps-reports", fc(data.reports.map((r) => point(r.location, { id: r.id, type: r.type }))));
  setData(map, "fgps-origin", fc(p.origin && p.originIsManual ? [point(p.origin)] : []));
  setData(map, "fgps-user", fc(p.user ? [point(p.user.lngLat, p.user.heading !== null ? { heading: p.user.heading } : {})] : []));
  setData(
    map,
    "fgps-user-accuracy",
    fc(p.user && p.user.accuracy > 15 && p.user.accuracy < 2000 ? [accuracyCircle(p.user.lngLat, p.user.accuracy)] : []),
  );
}
