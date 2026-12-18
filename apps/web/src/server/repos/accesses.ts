import type { AccessPoint, AccessPointInput, LngLat, QueueObservation, QueueObservationInput } from "@fronteira/core";
import { query } from "../db";

const COLS = `id, slug, name, description, direction, ST_AsGeoJSON(entry_point)::json AS entry,
  entry_bearing, ST_AsGeoJSON(bridge_point)::json AS bridge, status, last_verified_at, notes, updated_at`;

interface Row {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  direction: AccessPoint["direction"];
  entry: { coordinates: LngLat };
  entry_bearing: number | null;
  bridge: { coordinates: LngLat };
  status: AccessPoint["status"];
  last_verified_at: string | null;
  notes: string | null;
  updated_at: string;
}

const toDomain = (r: Row): AccessPoint => ({
  id: r.id,
  slug: r.slug,
  name: r.name,
  description: r.description,
  direction: r.direction,
  entryPoint: r.entry.coordinates,
  entryBearing: r.entry_bearing,
  bridgePoint: r.bridge.coordinates,
  status: r.status,
  lastVerifiedAt: r.last_verified_at,
  notes: r.notes,
  updatedAt: r.updated_at,
});

const pt = (p: LngLat) => JSON.stringify({ type: "Point", coordinates: p });

export async function listAccesses(): Promise<AccessPoint[]> {
  return (await query<Row>(`SELECT ${COLS} FROM access_points ORDER BY direction, name`)).map(toDomain);
}

export async function getAccess(id: string): Promise<AccessPoint | null> {
  const rows = await query<Row>(`SELECT ${COLS} FROM access_points WHERE id=$1`, [id]);
  return rows[0] ? toDomain(rows[0]) : null;
}

export async function upsertAccess(input: AccessPointInput, id?: string): Promise<AccessPoint | null> {
  const params = [
    input.slug,
    input.name,
    input.description,
    input.direction,
    pt(input.entryPoint),
    input.entryBearing,
    pt(input.bridgePoint),
    input.status,
    input.lastVerifiedAt,
    input.notes,
  ];
  if (id) {
    const rows = await query<Row>(
      `UPDATE access_points SET slug=$2, name=$3, description=$4, direction=$5,
        entry_point=ST_SetSRID(ST_GeomFromGeoJSON($6),4326), entry_bearing=$7,
        bridge_point=ST_SetSRID(ST_GeomFromGeoJSON($8),4326), status=$9, last_verified_at=$10, notes=$11,
        updated_at=now() WHERE id=$1 RETURNING ${COLS}`,
      [id, ...params],
    );
    return rows[0] ? toDomain(rows[0]) : null;
  }
  const rows = await query<Row>(
    `INSERT INTO access_points (slug, name, description, direction, entry_point, entry_bearing, bridge_point,
       status, last_verified_at, notes)
     VALUES ($1,$2,$3,$4,ST_SetSRID(ST_GeomFromGeoJSON($5),4326),$6,ST_SetSRID(ST_GeomFromGeoJSON($7),4326),$8,$9,$10)
     RETURNING ${COLS}`,
    params,
  );
  return toDomain(rows[0]!);
}

interface ObsRow {
  access_id: string;
  queue_end: { coordinates: LngLat } | null;
  queue_end_bearing: number | null;
  length_m: number | null;
  wait_minutes: number | null;
  crossing_minutes: number | null;
  quality: QueueObservation["quality"];
  source: string;
  observed_at: string;
  confidence: number | null;
}

/** Observação mais recente de cada acesso. */
export async function latestObservations(): Promise<Map<string, QueueObservation>> {
  const rows = await query<ObsRow>(
    `SELECT DISTINCT ON (access_id) access_id, ST_AsGeoJSON(queue_end)::json AS queue_end, queue_end_bearing,
       length_m, wait_minutes, crossing_minutes, quality, source, observed_at, confidence
     FROM queue_observations ORDER BY access_id, observed_at DESC`,
  );
  return new Map(
    rows.map((r) => [
      r.access_id,
      {
        accessId: r.access_id,
        queueEnd: r.queue_end?.coordinates ?? null,
        queueEndBearing: r.queue_end_bearing,
        lengthM: r.length_m,
        waitMinutes: r.wait_minutes,
        crossingMinutes: r.crossing_minutes,
        quality: r.quality,
        source: r.source,
        observedAt: r.observed_at,
        confidence: r.confidence,
      },
    ]),
  );
}

export async function addObservation(
  accessId: string,
  o: QueueObservationInput,
  by: { adminId?: string; dataSourceId?: string },
) {
  await query(
    `INSERT INTO queue_observations (access_id, queue_end, queue_end_bearing, length_m, wait_minutes,
       crossing_minutes, quality, source, observed_at, created_by, data_source_id)
     VALUES ($1, CASE WHEN $2::text IS NULL THEN NULL ELSE ST_SetSRID(ST_GeomFromGeoJSON($2),4326) END,
       $3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [
      accessId,
      o.queueEnd ? pt(o.queueEnd) : null,
      o.queueEndBearing,
      o.lengthM,
      o.waitMinutes,
      o.crossingMinutes,
      o.quality,
      o.source,
      o.observedAt,
      by.adminId ?? null,
      by.dataSourceId ?? null,
    ],
  );
}
