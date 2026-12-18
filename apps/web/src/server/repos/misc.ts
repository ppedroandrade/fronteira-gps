import type { LngLat } from "@fronteira/core";
import { query } from "../db";

export interface PublicCamera {
  id: string;
  name: string;
  location: LngLat;
  operator: string;
  status: "registered" | "active" | "inactive";
}

/** Câmeras cadastradas com autorização. A URL do stream nunca é exposta. */
export async function listCameras(): Promise<PublicCamera[]> {
  const rows = await query<{ id: string; name: string; loc: { coordinates: LngLat }; operator: string; status: PublicCamera["status"] }>(
    `SELECT id, name, ST_AsGeoJSON(location)::json AS loc, operator, status FROM cameras WHERE status <> 'inactive'`,
  );
  return rows.map((r) => ({ id: r.id, name: r.name, location: r.loc.coordinates, operator: r.operator, status: r.status }));
}

export interface TrafficCondition {
  id: string;
  geometry: LngLat[];
  level: "fluid" | "moderate" | "heavy" | "congested" | "blocked";
  avgSpeedKmh: number | null;
  quality: "real" | "estimated" | "simulated";
  source: string;
  observedAt: string;
  expiresAt: string;
}

/** Condições de trânsito ainda válidas (alimentadas por fontes autorizadas). */
export async function activeTraffic(): Promise<TrafficCondition[]> {
  const rows = await query<{
    id: string;
    g: { coordinates: LngLat[] };
    level: TrafficCondition["level"];
    avg_speed_kmh: number | null;
    quality: TrafficCondition["quality"];
    source: string;
    observed_at: string;
    expires_at: string;
  }>(
    `SELECT id, ST_AsGeoJSON(geom)::json AS g, level, avg_speed_kmh, quality, source, observed_at, expires_at
     FROM segment_conditions WHERE expires_at > now() ORDER BY observed_at DESC LIMIT 5000`,
  );
  return rows.map((r) => ({
    id: r.id,
    geometry: r.g.coordinates,
    level: r.level,
    avgSpeedKmh: r.avg_speed_kmh,
    quality: r.quality,
    source: r.source,
    observedAt: r.observed_at,
    expiresAt: r.expires_at,
  }));
}

export async function addTrafficCondition(c: Omit<TrafficCondition, "id">, dataSourceId: string) {
  await query(
    `INSERT INTO segment_conditions (geom, level, avg_speed_kmh, quality, source, data_source_id, observed_at, expires_at)
     VALUES (ST_SetSRID(ST_GeomFromGeoJSON($1),4326),$2,$3,$4,$5,$6,$7,$8)`,
    [
      JSON.stringify({ type: "LineString", coordinates: c.geometry }),
      c.level,
      c.avgSpeedKmh,
      c.quality,
      c.source,
      dataSourceId,
      c.observedAt,
      c.expiresAt,
    ],
  );
}

export async function findDataSourceByKeyHash(hash: string) {
  const rows = await query<{ id: string; name: string; kind: string }>(
    `SELECT id, name, kind FROM data_sources WHERE api_key_hash=$1 AND active`,
    [hash],
  );
  return rows[0] ?? null;
}

export async function findAdminByEmail(email: string) {
  const rows = await query<{ id: string; email: string; password_hash: string; role: "admin" | "editor"; active: boolean }>(
    `SELECT id, email, password_hash, role, active FROM admin_users WHERE lower(email) = lower($1)`,
    [email],
  );
  return rows[0] ?? null;
}

export async function touchLogin(id: string) {
  await query(`UPDATE admin_users SET last_login_at=now() WHERE id=$1`, [id]);
}

export async function listAudit(limit = 100) {
  return query<{ id: string; actor_email: string | null; action: string; entity: string; entity_id: string | null; details: unknown; created_at: string }>(
    `SELECT a.id, u.email AS actor_email, a.action, a.entity, a.entity_id, a.details, a.created_at
     FROM audit_log a LEFT JOIN admin_users u ON u.id = a.actor_id ORDER BY a.created_at DESC LIMIT $1`,
    [limit],
  );
}
