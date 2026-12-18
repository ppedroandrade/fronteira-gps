import type { LngLat, Restriction, RestrictionInput, RestrictionStatus } from "@fronteira/core";
import { query } from "../db";

const COLS = `id, title, description, road_name, type, ST_AsGeoJSON(geom)::json AS geom, direction,
  days_of_week, start_time, end_time, valid_from, valid_until, timezone, status, source_type,
  source_detail, last_verified_at, created_at, updated_at`;

interface Row {
  id: string;
  title: string;
  description: string | null;
  road_name: string | null;
  type: Restriction["type"];
  geom: { coordinates: LngLat[] };
  direction: Restriction["direction"];
  days_of_week: number[];
  start_time: string | null;
  end_time: string | null;
  valid_from: string | null;
  valid_until: string | null;
  timezone: string;
  status: RestrictionStatus;
  source_type: Restriction["sourceType"];
  source_detail: string | null;
  last_verified_at: string | null;
  created_at: string;
  updated_at: string;
}

const toDomain = (r: Row): Restriction => ({
  id: r.id,
  title: r.title,
  description: r.description,
  roadName: r.road_name,
  type: r.type,
  geometry: r.geom.coordinates,
  direction: r.direction,
  daysOfWeek: r.days_of_week as Restriction["daysOfWeek"],
  startTime: r.start_time,
  endTime: r.end_time,
  validFrom: r.valid_from,
  validUntil: r.valid_until,
  timezone: r.timezone,
  status: r.status,
  sourceType: r.source_type,
  sourceDetail: r.source_detail,
  lastVerifiedAt: r.last_verified_at,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const lineWkt = (g: LngLat[]) => JSON.stringify({ type: "LineString", coordinates: g });

export async function listRestrictions(filter: { status?: RestrictionStatus } = {}): Promise<Restriction[]> {
  const rows = filter.status
    ? await query<Row>(`SELECT ${COLS} FROM restrictions WHERE status = $1 ORDER BY updated_at DESC`, [filter.status])
    : await query<Row>(`SELECT ${COLS} FROM restrictions ORDER BY updated_at DESC`);
  return rows.map(toDomain);
}

export async function getRestriction(id: string): Promise<Restriction | null> {
  const rows = await query<Row>(`SELECT ${COLS} FROM restrictions WHERE id = $1`, [id]);
  return rows[0] ? toDomain(rows[0]) : null;
}

export async function createRestriction(input: RestrictionInput, actorId: string): Promise<Restriction> {
  const rows = await query<Row>(
    `INSERT INTO restrictions (title, description, road_name, type, geom, direction, days_of_week, start_time,
       end_time, valid_from, valid_until, timezone, status, source_type, source_detail, last_verified_at,
       created_by, updated_by)
     VALUES ($1,$2,$3,$4,ST_SetSRID(ST_GeomFromGeoJSON($5),4326),$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$17)
     RETURNING ${COLS}`,
    [
      input.title,
      input.description,
      input.roadName,
      input.type,
      lineWkt(input.geometry),
      input.direction,
      input.daysOfWeek,
      input.startTime,
      input.endTime,
      input.validFrom,
      input.validUntil,
      input.timezone,
      input.status,
      input.sourceType,
      input.sourceDetail,
      input.lastVerifiedAt,
      actorId,
    ],
  );
  return toDomain(rows[0]!);
}

export async function updateRestriction(id: string, input: RestrictionInput, actorId: string): Promise<Restriction | null> {
  const rows = await query<Row>(
    `UPDATE restrictions SET title=$2, description=$3, road_name=$4, type=$5,
       geom=ST_SetSRID(ST_GeomFromGeoJSON($6),4326), direction=$7, days_of_week=$8, start_time=$9, end_time=$10,
       valid_from=$11, valid_until=$12, timezone=$13, status=$14, source_type=$15, source_detail=$16,
       last_verified_at=$17, updated_by=$18, updated_at=now()
     WHERE id=$1 RETURNING ${COLS}`,
    [
      id,
      input.title,
      input.description,
      input.roadName,
      input.type,
      lineWkt(input.geometry),
      input.direction,
      input.daysOfWeek,
      input.startTime,
      input.endTime,
      input.validFrom,
      input.validUntil,
      input.timezone,
      input.status,
      input.sourceType,
      input.sourceDetail,
      input.lastVerifiedAt,
      actorId,
    ],
  );
  return rows[0] ? toDomain(rows[0]) : null;
}

export async function setRestrictionStatus(id: string, status: RestrictionStatus, actorId: string) {
  const rows = await query<Row>(
    `UPDATE restrictions SET status=$2, updated_by=$3, updated_at=now() WHERE id=$1 RETURNING ${COLS}`,
    [id, status, actorId],
  );
  return rows[0] ? toDomain(rows[0]) : null;
}

export async function markRestrictionVerified(id: string, actorId: string) {
  const rows = await query<Row>(
    `UPDATE restrictions SET last_verified_at=now(), updated_by=$2, updated_at=now() WHERE id=$1 RETURNING ${COLS}`,
    [id, actorId],
  );
  return rows[0] ? toDomain(rows[0]) : null;
}

export async function deleteRestriction(id: string): Promise<boolean> {
  const rows = await query(`DELETE FROM restrictions WHERE id=$1 RETURNING id`, [id]);
  return rows.length > 0;
}
