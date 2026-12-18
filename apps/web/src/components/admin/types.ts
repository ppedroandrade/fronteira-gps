import type { AccessPoint, LngLat, QueueObservation, Restriction } from "@fronteira/core";

export interface MatchInfo {
  matched: boolean;
  blockedEdges: number;
  bannedTurns: number;
  warnings: string[];
  geometry: { blocked: LngLat[][]; turns: LngLat[][] };
}

export type AdminRestriction = Restriction & { inEffectNow: boolean; match: MatchInfo | null };

export type AdminAccess = AccessPoint & { latestObservation: QueueObservation | null };

export interface AdminReport {
  id: string;
  type: string;
  location: LngLat;
  note: string | null;
  status: string;
  confirmations: number;
  disputes: number;
  confidence: string;
  verified: boolean;
  createdAt: string;
  expiresAt: string;
}

export interface AuditEntry {
  id: string;
  actor_email: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  details: unknown;
  created_at: string;
}

export interface MatchPreview {
  matched: boolean;
  warnings: string[];
  blockedEdges: number;
  bannedTurns: number;
  geometry: { blocked: LngLat[][]; turns: LngLat[][] };
  roadNames: string[];
}
