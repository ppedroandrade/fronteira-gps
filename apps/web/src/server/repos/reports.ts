import {
  reportConfidence,
  reportExpiresAt,
  type Confidence,
  type LngLat,
  type ReportInput,
  type ReportStatus,
  type ReportType,
} from "@fronteira/core";
import { query, tx } from "../db";

export interface PublicReport {
  id: string;
  type: ReportType;
  location: LngLat;
  note: string | null;
  status: ReportStatus;
  confirmations: number;
  disputes: number;
  confidence: Confidence;
  verified: boolean;
  createdAt: string;
  expiresAt: string;
}

interface Row {
  id: string;
  type: ReportType;
  loc: { coordinates: LngLat };
  note: string | null;
  status: ReportStatus;
  confirmations: number;
  disputes: number;
  created_at: string;
  expires_at: string;
}

const COLS = `id, type, ST_AsGeoJSON(location)::json AS loc, note, status, confirmations, disputes, created_at, expires_at`;

const toPublic = (r: Row): PublicReport => ({
  id: r.id,
  type: r.type,
  location: r.loc.coordinates,
  note: r.note,
  status: r.status,
  confirmations: r.confirmations,
  disputes: r.disputes,
  confidence: reportConfidence(r.confirmations, r.disputes),
  verified: r.status === "confirmed" || r.status === "promoted",
  createdAt: r.created_at,
  expiresAt: r.expires_at,
});

export async function activeReports(): Promise<PublicReport[]> {
  const rows = await query<Row>(
    `SELECT ${COLS} FROM user_reports WHERE status IN ('open','confirmed') AND expires_at > now()
     ORDER BY created_at DESC LIMIT 500`,
  );
  return rows.map(toPublic);
}

export async function allReports(limit = 200): Promise<PublicReport[]> {
  return (await query<Row>(`SELECT ${COLS} FROM user_reports ORDER BY created_at DESC LIMIT $1`, [limit])).map(toPublic);
}

export async function createReport(input: ReportInput, clientHash: string, now = new Date()): Promise<PublicReport> {
  const rows = await query<Row>(
    `INSERT INTO user_reports (type, location, note, client_hash, expires_at)
     VALUES ($1, ST_SetSRID(ST_MakePoint($2,$3),4326), $4, $5, $6) RETURNING ${COLS}`,
    [input.type, input.location[0], input.location[1], input.note, clientHash, reportExpiresAt(input.type, now).toISOString()],
  );
  return toPublic(rows[0]!);
}

/** Conta relatos recentes do mesmo cliente (anti-abuso). */
export async function recentReportsBy(clientHash: string, minutes: number): Promise<number> {
  const rows = await query<{ n: string }>(
    `SELECT count(*) AS n FROM user_reports WHERE client_hash=$1 AND created_at > now() - ($2 || ' minutes')::interval`,
    [clientHash, String(minutes)],
  );
  return Number(rows[0]?.n ?? 0);
}

export type VoteResult = "ok" | "not_found" | "already_voted" | "own_report";

export async function voteReport(id: string, clientHash: string, kind: "confirm" | "dispute"): Promise<VoteResult> {
  return tx(async (c) => {
    const r = await c.query<{ client_hash: string; type: ReportType; created_at: string; confirmations: number }>(
      `SELECT client_hash, type, created_at, confirmations FROM user_reports
       WHERE id=$1 AND status IN ('open','confirmed') AND expires_at > now() FOR UPDATE`,
      [id],
    );
    const rep = r.rows[0];
    if (!rep) return "not_found";
    if (rep.client_hash === clientHash) return "own_report";
    const ins = await c.query(
      `INSERT INTO report_votes (report_id, client_hash, kind) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING 1`,
      [id, clientHash, kind],
    );
    if (ins.rowCount === 0) return "already_voted";
    if (kind === "confirm") {
      const confirmations = rep.confirmations + 1;
      await c.query(`UPDATE user_reports SET confirmations=$2, expires_at=$3 WHERE id=$1`, [
        id,
        confirmations,
        reportExpiresAt(rep.type, new Date(rep.created_at), confirmations).toISOString(),
      ]);
    } else {
      await c.query(`UPDATE user_reports SET disputes = disputes + 1 WHERE id=$1`, [id]);
    }
    return "ok";
  });
}

export async function moderateReport(
  id: string,
  action: "confirm" | "dismiss" | "promote",
  actorId: string,
  promotedRestrictionId: string | null = null,
) {
  const status = action === "confirm" ? "confirmed" : action === "dismiss" ? "dismissed" : "promoted";
  const rows = await query<Row>(
    `UPDATE user_reports SET status=$2, moderated_by=$3, moderated_at=now(),
       promoted_restriction_id=COALESCE($4, promoted_restriction_id)
     WHERE id=$1 RETURNING ${COLS}`,
    [id, status, actorId, promotedRestrictionId],
  );
  return rows[0] ? toPublic(rows[0]) : null;
}
