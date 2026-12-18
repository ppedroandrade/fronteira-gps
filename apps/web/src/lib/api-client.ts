/** Cliente tipado das APIs públicas. Espelha as respostas de src/app/api/**. */
import type { Confidence, CrossingDirection, DataQuality, LngLat, QualifiedValue, ReportType } from "@fronteira/core";

export type { CrossingDirection, LngLat, QualifiedValue, DataQuality, Confidence, ReportType };

/** Mesma ordem de REPORT_TYPES em @fronteira/core (sem importar código do core no cliente). */
export const REPORT_TYPE_LIST: ReportType[] = [
  "accident",
  "road_blocked",
  "cones",
  "traffic_change",
  "enforcement",
  "congestion",
];

export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown; requestId?: string };
}

export class ApiClientError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export interface MetaResponse {
  bbox: { minLon: number; minLat: number; maxLon: number; maxLat: number };
  center: LngLat;
  zoom: number;
  graph: { available: true; kind: "real" | "simulated"; source: string; loadedAt: string } | { available: false };
  showUnvalidatedAccesses: boolean;
  realtimeTraffic: "unavailable" | "partial" | "available";
}

export type StepModifier =
  | "straight"
  | "slight_left"
  | "left"
  | "sharp_left"
  | "slight_right"
  | "right"
  | "sharp_right"
  | null;

export interface RouteStepDto {
  type: "depart" | "turn" | "continue" | "arrive";
  modifier: StepModifier;
  roadName: string | null;
  location: LngLat;
  distanceM: number;
}

export interface RouteDto {
  coordinates: LngLat[];
  distanceM: number;
  durationS: number;
  steps: RouteStepDto[];
}

export interface RouteOptionDto {
  access: {
    id: string;
    slug: string;
    name: string;
    direction: CrossingDirection;
    status: "validated" | "pending_validation" | "disabled";
    lastVerifiedAt: string | null;
  };
  available: boolean;
  unavailableReason: string | null;
  target: "queue_end" | "access_entry";
  distanceM: number | null;
  driveTime: QualifiedValue<number>;
  queueLengthM: QualifiedValue<number>;
  queueWaitMinutes: QualifiedValue<number>;
  crossingMinutes: QualifiedValue<number>;
  totalMinutes: number | null;
  totalIsPartial: boolean;
  route: RouteDto | null;
  alternatives: RouteDto[];
}

export interface PlanResponse {
  generatedAt: string;
  at: string;
  direction: CrossingDirection;
  basis: "total" | "drive_only" | "none";
  graph: { kind: "real" | "simulated"; source: string; loadedAt: string };
  realtimeTraffic: "unavailable" | "partial" | "available";
  restrictionsInEffect: number;
  restrictionsApplied: number;
  warnings: Array<{ code: string; message: string; restrictionId?: string }>;
  options: RouteOptionDto[];
}

export interface PublicRestriction {
  id: string;
  title: string;
  roadName: string | null;
  type: "closure" | "one_way" | "turn_ban";
  direction: "both" | "forward" | "backward";
  geometry: LngLat[];
  daysOfWeek: number[];
  startTime: string | null;
  endTime: string | null;
  validUntil: string | null;
  inEffectNow: boolean;
  appliedToRouting: boolean | null;
  sourceType: string;
  lastVerifiedAt: string | null;
  updatedAt: string;
}

export interface PublicAccess {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  direction: CrossingDirection;
  entryPoint: LngLat;
  entryBearing: number | null;
  bridgePoint: LngLat;
  status: "validated" | "pending_validation" | "disabled";
  lastVerifiedAt: string | null;
  notes: string | null;
  updatedAt: string;
}

export interface PublicReport {
  id: string;
  type: ReportType;
  location: LngLat;
  note: string | null;
  status: string;
  confirmations: number;
  disputes: number;
  confidence: Confidence;
  verified: boolean;
  createdAt: string;
  expiresAt: string;
}

/** Câmera autorizada e habilitada; métricas agregadas (sem imagem, sem endereço do stream). */
export interface PublicCamera {
  id: string;
  name: string;
  owner: string;
  side: "BR" | "PY";
  viewDescription: string | null;
  location: LngLat | null;
  lastObservationAt: string | null;
  latest: {
    windowStart: string;
    windowEnd: string;
    vehiclesToBrazil: number;
    vehiclesToParaguay: number;
    stoppedVehicles: number;
    queueLengthM: number | null;
    queueOccupancy: number | null;
    quality: "estimated" | "simulated";
    confidence: number;
    frozen: boolean;
  } | null;
}

export type TrafficLevel = "fluid" | "moderate" | "heavy" | "congested" | "blocked";

export interface TrafficCondition {
  id: string;
  geometry: LngLat[];
  level: TrafficLevel;
  avgSpeedKmh: number | null;
  quality: "real" | "estimated" | "simulated";
  source: string;
  observedAt: string;
  expiresAt: string;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
      cache: "no-store",
    });
  } catch {
    throw new ApiClientError(0, "network_error", "Falha de rede");
  }
  if (!res.ok) {
    let body: ApiErrorBody | null = null;
    try {
      body = (await res.json()) as ApiErrorBody;
    } catch {
      body = null;
    }
    throw new ApiClientError(res.status, body?.error.code ?? "http_error", body?.error.message ?? `HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

export const api = {
  meta: () => request<MetaResponse>("/api/meta"),
  plan: (body: { origin: LngLat; direction: CrossingDirection; heading?: number }) =>
    request<PlanResponse>("/api/routes", { method: "POST", body: JSON.stringify(body) }),
  restrictions: () => request<{ restrictions: PublicRestriction[] }>("/api/restrictions"),
  accesses: () => request<{ accesses: PublicAccess[] }>("/api/accesses"),
  reports: () => request<{ reports: PublicReport[] }>("/api/reports"),
  cameras: () => request<{ cameras: PublicCamera[] }>("/api/cameras"),
  traffic: () => request<{ available: boolean; conditions: TrafficCondition[] }>("/api/traffic"),
  createReport: (body: { type: ReportType; location: LngLat; note: string | null }) =>
    request<{ report: PublicReport }>("/api/reports", { method: "POST", body: JSON.stringify(body) }),
  voteReport: (id: string, kind: "confirm" | "dispute") =>
    request<{ ok: true }>(`/api/reports/${id}/vote`, { method: "POST", body: JSON.stringify({ kind }) }),
};
