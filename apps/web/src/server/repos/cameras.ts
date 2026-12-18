import type { CameraAuthorizationStatus, CameraObservation, LngLat } from "@fronteira/core";
import { query, tx } from "../db";

export interface AdminCamera {
  id: string;
  slug: string;
  name: string;
  owner: string;
  side: "BR" | "PY";
  viewDescription: string | null;
  location: LngLat | null;
  accessId: string | null;
  sourcePageUrl: string | null;
  termsUrl: string | null;
  termsSummary: string | null;
  cameraKind: "fixed" | "ptz" | "rotating" | "unknown";
  streamType: "hls" | "rtsp" | "mjpeg" | "http_image" | "youtube" | "file" | "unknown";
  streamUrl: string | null;
  authorizationStatus: CameraAuthorizationStatus;
  authorizationRef: string | null;
  authorizationNotes: string | null;
  authorizedAt: string | null;
  authorizedByEmail: string | null;
  enabled: boolean;
  dataSourceId: string | null;
  analysisConfig: unknown;
  lastObservationAt: string | null;
  createdAt: string;
  updatedAt: string;
}

const COLS = `c.id, c.slug, c.name, c.owner, c.side, c.view_description, ST_AsGeoJSON(c.location)::json AS loc,
  c.access_id, c.source_page_url, c.terms_url, c.terms_summary, c.camera_kind, c.stream_type, c.stream_url,
  c.authorization_status, c.authorization_ref, c.authorization_notes, c.authorized_at, u.email AS authorized_by_email,
  c.enabled, c.data_source_id, c.analysis_config, c.last_observation_at, c.created_at, c.updated_at`;
const FROM = `FROM cameras c LEFT JOIN admin_users u ON u.id = c.authorized_by`;

interface Row {
  id: string;
  slug: string;
  name: string;
  owner: string;
  side: AdminCamera["side"];
  view_description: string | null;
  loc: { coordinates: LngLat } | null;
  access_id: string | null;
  source_page_url: string | null;
  terms_url: string | null;
  terms_summary: string | null;
  camera_kind: AdminCamera["cameraKind"];
  stream_type: AdminCamera["streamType"];
  stream_url: string | null;
  authorization_status: CameraAuthorizationStatus;
  authorization_ref: string | null;
  authorization_notes: string | null;
  authorized_at: string | null;
  authorized_by_email: string | null;
  enabled: boolean;
  data_source_id: string | null;
  analysis_config: unknown;
  last_observation_at: string | null;
  created_at: string;
  updated_at: string;
}

const toDomain = (r: Row): AdminCamera => ({
  id: r.id,
  slug: r.slug,
  name: r.name,
  owner: r.owner,
  side: r.side,
  viewDescription: r.view_description,
  location: r.loc?.coordinates ?? null,
  accessId: r.access_id,
  sourcePageUrl: r.source_page_url,
  termsUrl: r.terms_url,
  termsSummary: r.terms_summary,
  cameraKind: r.camera_kind,
  streamType: r.stream_type,
  streamUrl: r.stream_url,
  authorizationStatus: r.authorization_status,
  authorizationRef: r.authorization_ref,
  authorizationNotes: r.authorization_notes,
  authorizedAt: r.authorized_at,
  authorizedByEmail: r.authorized_by_email,
  enabled: r.enabled,
  dataSourceId: r.data_source_id,
  analysisConfig: r.analysis_config,
  lastObservationAt: r.last_observation_at,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const pt = (p: LngLat | null) => (p ? JSON.stringify({ type: "Point", coordinates: p }) : null);

export async function listAdminCameras(): Promise<AdminCamera[]> {
  return (await query<Row>(`SELECT ${COLS} ${FROM} ORDER BY c.enabled DESC, c.side, c.name`)).map(toDomain);
}

export async function getCamera(id: string): Promise<AdminCamera | null> {
  const rows = await query<Row>(`SELECT ${COLS} ${FROM} WHERE c.id=$1`, [id]);
  return rows[0] ? toDomain(rows[0]) : null;
}

/** Campos editáveis de metadados (autorização e habilitação têm rotas próprias). */
export interface CameraMetaInput {
  slug: string;
  name: string;
  owner: string;
  side: AdminCamera["side"];
  viewDescription: string | null;
  location: LngLat | null;
  accessId: string | null;
  sourcePageUrl: string | null;
  termsUrl: string | null;
  termsSummary: string | null;
  cameraKind: AdminCamera["cameraKind"];
  streamType: AdminCamera["streamType"];
  streamUrl: string | null;
  dataSourceId: string | null;
  analysisConfig: unknown;
}

function metaParams(i: CameraMetaInput) {
  return [
    i.slug,
    i.name,
    i.owner,
    i.side,
    i.viewDescription,
    pt(i.location),
    i.accessId,
    i.sourcePageUrl,
    i.termsUrl,
    i.termsSummary,
    i.cameraKind,
    i.streamType,
    i.streamUrl,
    i.dataSourceId,
    i.analysisConfig === null || i.analysisConfig === undefined ? null : JSON.stringify(i.analysisConfig),
  ];
}

export async function createCamera(i: CameraMetaInput): Promise<AdminCamera> {
  const rows = await query<{ id: string }>(
    `INSERT INTO cameras (slug, name, owner, side, view_description, location, access_id, source_page_url, terms_url,
       terms_summary, camera_kind, stream_type, stream_url, data_source_id, analysis_config)
     VALUES ($1,$2,$3,$4,$5,CASE WHEN $6::text IS NULL THEN NULL ELSE ST_SetSRID(ST_GeomFromGeoJSON($6),4326) END,
       $7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb)
     RETURNING id`,
    metaParams(i),
  );
  return (await getCamera(rows[0]!.id))!;
}

export async function updateCamera(id: string, i: CameraMetaInput): Promise<AdminCamera | null> {
  const rows = await query<{ id: string }>(
    `UPDATE cameras SET slug=$2, name=$3, owner=$4, side=$5, view_description=$6,
       location=CASE WHEN $7::text IS NULL THEN NULL ELSE ST_SetSRID(ST_GeomFromGeoJSON($7),4326) END,
       access_id=$8, source_page_url=$9, terms_url=$10, terms_summary=$11, camera_kind=$12, stream_type=$13,
       stream_url=$14, data_source_id=$15, analysis_config=$16::jsonb,
       -- Mudou o stream ou a configuração: precisa ser habilitada de novo, conscientemente.
       enabled = enabled AND stream_url IS NOT DISTINCT FROM $14 AND analysis_config IS NOT DISTINCT FROM $16::jsonb
     WHERE id=$1 RETURNING id`,
    [id, ...metaParams(i)],
  );
  return rows[0] ? getCamera(id) : null;
}

export async function deleteCamera(id: string): Promise<boolean> {
  return (await query(`DELETE FROM cameras WHERE id=$1 RETURNING id`, [id])).length > 0;
}

export async function setCameraAuthorization(
  id: string,
  a: { status: CameraAuthorizationStatus; ref: string | null; notes: string | null },
  adminId: string,
): Promise<AdminCamera | null> {
  const rows = await query<{ id: string }>(
    `UPDATE cameras SET authorization_status=$2, authorization_ref=$3, authorization_notes=$4,
       authorized_at = CASE WHEN $2 = 'authorized' THEN now() ELSE authorized_at END,
       authorized_by = CASE WHEN $2 = 'authorized' THEN $5::uuid ELSE authorized_by END
     WHERE id=$1 RETURNING id`,
    [id, a.status, a.ref, a.notes, adminId],
  );
  return rows[0] ? getCamera(id) : null;
}

export async function setCameraEnabled(id: string, enabled: boolean): Promise<AdminCamera | null> {
  const rows = await query<{ id: string }>(`UPDATE cameras SET enabled=$2 WHERE id=$1 RETURNING id`, [id, enabled]);
  return rows[0] ? getCamera(id) : null;
}

/** Câmeras que o serviço de visão de uma fonte pode analisar. */
export async function camerasForSource(dataSourceId: string) {
  return query<{
    id: string;
    slug: string;
    name: string;
    stream_type: AdminCamera["streamType"];
    stream_url: string;
    camera_kind: AdminCamera["cameraKind"];
    analysis_config: unknown;
  }>(
    `SELECT id, slug, name, stream_type, stream_url, camera_kind, analysis_config FROM cameras
     WHERE enabled AND authorization_status = 'authorized' AND stream_url IS NOT NULL AND data_source_id = $1
     ORDER BY slug`,
    [dataSourceId],
  );
}

export interface CameraObservationRow {
  id: string;
  windowStart: string;
  windowEnd: string;
  framesAnalyzed: number;
  vehiclesToBrazil: number;
  vehiclesToParaguay: number;
  vehiclesByClass: Record<string, number>;
  stoppedVehicles: number;
  queueLengthM: number | null;
  queueOccupancy: number | null;
  confidence: number;
  detector: "yolo" | "motion";
  frozen: boolean;
  quality: "estimated" | "simulated";
  createdAt: string;
}

const OBS_COLS = `id, window_start, window_end, frames_analyzed, vehicles_to_brazil, vehicles_to_paraguay,
  vehicles_by_class, stopped_vehicles, queue_length_m, queue_occupancy, confidence, detector, frozen, quality, created_at`;

interface ObsRow {
  id: string;
  camera_id?: string;
  window_start: string;
  window_end: string;
  frames_analyzed: number;
  vehicles_to_brazil: number;
  vehicles_to_paraguay: number;
  vehicles_by_class: Record<string, number>;
  stopped_vehicles: number;
  queue_length_m: number | null;
  queue_occupancy: number | null;
  confidence: number;
  detector: "yolo" | "motion";
  frozen: boolean;
  quality: "estimated" | "simulated";
  created_at: string;
}

const obsToDomain = (r: ObsRow): CameraObservationRow => ({
  id: r.id,
  windowStart: r.window_start,
  windowEnd: r.window_end,
  framesAnalyzed: r.frames_analyzed,
  vehiclesToBrazil: r.vehicles_to_brazil,
  vehiclesToParaguay: r.vehicles_to_paraguay,
  vehiclesByClass: r.vehicles_by_class,
  stoppedVehicles: r.stopped_vehicles,
  queueLengthM: r.queue_length_m,
  queueOccupancy: r.queue_occupancy,
  confidence: r.confidence,
  detector: r.detector,
  frozen: r.frozen,
  quality: r.quality,
  createdAt: r.created_at,
});

export async function recentCameraObservations(cameraId: string, limit = 20): Promise<CameraObservationRow[]> {
  return (
    await query<ObsRow>(`SELECT ${OBS_COLS} FROM camera_observations WHERE camera_id=$1 ORDER BY window_end DESC LIMIT $2`, [
      cameraId,
      limit,
    ])
  ).map(obsToDomain);
}

/**
 * Grava a observação da câmera e, se for o caso, a observação de fila derivada,
 * na mesma transação.
 */
export async function recordCameraObservation(
  camera: { id: string },
  o: CameraObservation,
  dataSourceId: string,
  queue: { accessId: string; lengthM: number | null; source: string; observedAt: string; confidence: number } | null,
): Promise<{ id: string; queueObservationId: string | null }> {
  return tx(async (c) => {
    const ins = await c.query<{ id: string }>(
      `INSERT INTO camera_observations (camera_id, data_source_id, window_start, window_end, frames_analyzed,
         vehicles_to_brazil, vehicles_to_paraguay, vehicles_by_class, stopped_vehicles, queue_length_m,
         queue_occupancy, confidence, detector, frozen, quality)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12,$13,$14,$15) RETURNING id`,
      [
        camera.id,
        dataSourceId,
        o.windowStart,
        o.windowEnd,
        o.framesAnalyzed,
        o.vehiclesCounted.to_brazil,
        o.vehiclesCounted.to_paraguay,
        JSON.stringify(o.vehiclesByClass),
        o.stoppedVehicles,
        o.queueLengthM,
        o.queueOccupancy,
        o.confidence,
        o.detector,
        o.frozen,
        o.quality,
      ],
    );
    await c.query(
      `UPDATE cameras SET last_observation_at = GREATEST(COALESCE(last_observation_at, $2::timestamptz), $2::timestamptz)
       WHERE id=$1`,
      [camera.id, o.windowEnd],
    );
    let queueObservationId: string | null = null;
    if (queue) {
      const q = await c.query<{ id: string }>(
        `INSERT INTO queue_observations (access_id, length_m, quality, source, observed_at, data_source_id, confidence)
         VALUES ($1,$2,'estimated',$3,$4,$5,$6) RETURNING id`,
        [queue.accessId, queue.lengthM, queue.source, queue.observedAt, dataSourceId, queue.confidence],
      );
      queueObservationId = q.rows[0]!.id;
    }
    return { id: ins.rows[0]!.id, queueObservationId };
  });
}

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

/** Câmeras habilitadas para o mapa público. A URL do stream nunca é exposta. */
export async function listPublicCameras(): Promise<PublicCamera[]> {
  const rows = await query<
    {
      id: string;
      name: string;
      owner: string;
      side: "BR" | "PY";
      view_description: string | null;
      loc: { coordinates: LngLat } | null;
      last_observation_at: string | null;
    } & Partial<ObsRow> & { obs_id: string | null }
  >(
    `SELECT c.id, c.name, c.owner, c.side, c.view_description, ST_AsGeoJSON(c.location)::json AS loc,
       c.last_observation_at, o.id AS obs_id, o.window_start, o.window_end, o.vehicles_to_brazil,
       o.vehicles_to_paraguay, o.stopped_vehicles, o.queue_length_m, o.queue_occupancy, o.quality, o.confidence, o.frozen
     FROM cameras c
     LEFT JOIN LATERAL (
       SELECT * FROM camera_observations co WHERE co.camera_id = c.id ORDER BY co.window_end DESC LIMIT 1
     ) o ON true
     WHERE c.enabled AND c.authorization_status = 'authorized'
     ORDER BY c.side, c.name`,
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    owner: r.owner,
    side: r.side,
    viewDescription: r.view_description,
    location: r.loc?.coordinates ?? null,
    lastObservationAt: r.last_observation_at,
    latest: r.obs_id
      ? {
          windowStart: r.window_start!,
          windowEnd: r.window_end!,
          vehiclesToBrazil: r.vehicles_to_brazil!,
          vehiclesToParaguay: r.vehicles_to_paraguay!,
          stoppedVehicles: r.stopped_vehicles!,
          queueLengthM: r.queue_length_m ?? null,
          queueOccupancy: r.queue_occupancy ?? null,
          quality: r.quality!,
          confidence: r.confidence!,
          frozen: r.frozen!,
        }
      : null,
  }));
}
