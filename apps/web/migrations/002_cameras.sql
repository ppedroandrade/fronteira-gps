-- Registro de fontes de câmera com status de autorização.
-- Regra central: só câmera AUTORIZADA (com referência do documento/e-mail do dono)
-- pode ter URL de stream e ser habilitada para análise. URL de fonte não autorizada
-- nunca é armazenada.

DROP TABLE IF EXISTS cameras;

CREATE TABLE cameras (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,80}$'),
  name text NOT NULL,
  owner text NOT NULL,
  side text NOT NULL CHECK (side IN ('BR', 'PY')),
  view_description text,
  -- Posição aproximada (opcional) para exibir no mapa.
  location geometry(Point, 4326),
  access_id uuid REFERENCES access_points(id) ON DELETE SET NULL,
  source_page_url text,
  terms_url text,
  terms_summary text,
  camera_kind text NOT NULL DEFAULT 'unknown' CHECK (camera_kind IN ('fixed', 'ptz', 'rotating', 'unknown')),
  stream_type text NOT NULL DEFAULT 'unknown'
    CHECK (stream_type IN ('hls', 'rtsp', 'mjpeg', 'http_image', 'youtube', 'file', 'unknown')),
  stream_url text,
  authorization_status text NOT NULL DEFAULT 'pending_authorization'
    CHECK (authorization_status IN ('pending_authorization', 'authorized', 'denied', 'revoked')),
  authorization_ref text,
  authorization_notes text,
  authorized_at timestamptz,
  authorized_by uuid REFERENCES admin_users(id),
  enabled boolean NOT NULL DEFAULT false,
  data_source_id uuid REFERENCES data_sources(id) ON DELETE SET NULL,
  analysis_config jsonb,
  last_observation_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- URL do stream só existe para fonte autorizada.
  CONSTRAINT cameras_stream_requires_authorization
    CHECK (stream_url IS NULL OR authorization_status = 'authorized'),
  -- Habilitada ⇒ autorizada, com referência da autorização e stream.
  CONSTRAINT cameras_enabled_requires_authorization
    CHECK (
      NOT enabled OR (
        authorization_status = 'authorized'
        AND authorization_ref IS NOT NULL AND length(btrim(authorization_ref)) > 0
        AND stream_url IS NOT NULL
      )
    ),
  CONSTRAINT cameras_authorized_requires_ref
    CHECK (authorization_status <> 'authorized' OR (authorization_ref IS NOT NULL AND length(btrim(authorization_ref)) > 0))
);

CREATE INDEX cameras_enabled_idx ON cameras (enabled) WHERE enabled;

-- Ao sair de "authorized" (negar, revogar, voltar a pendente): desabilita e apaga a URL
-- do stream na mesma operação. Qualquer outra tentativa de habilitar ou guardar stream
-- sem autorização é recusada pelas restrições CHECK acima.
CREATE FUNCTION cameras_enforce_authorization() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.authorization_status = 'authorized' AND NEW.authorization_status <> 'authorized' THEN
    NEW.enabled := false;
    NEW.stream_url := NULL;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER cameras_enforce_authorization
  BEFORE UPDATE ON cameras
  FOR EACH ROW EXECUTE FUNCTION cameras_enforce_authorization();

ALTER TABLE queue_observations
  ADD COLUMN confidence real CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1));

CREATE TABLE camera_observations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  camera_id uuid NOT NULL REFERENCES cameras(id) ON DELETE CASCADE,
  data_source_id uuid REFERENCES data_sources(id) ON DELETE SET NULL,
  window_start timestamptz NOT NULL,
  window_end timestamptz NOT NULL,
  frames_analyzed integer NOT NULL CHECK (frames_analyzed >= 0),
  vehicles_to_brazil integer NOT NULL CHECK (vehicles_to_brazil >= 0),
  vehicles_to_paraguay integer NOT NULL CHECK (vehicles_to_paraguay >= 0),
  vehicles_by_class jsonb NOT NULL DEFAULT '{}'::jsonb,
  stopped_vehicles integer NOT NULL CHECK (stopped_vehicles >= 0),
  queue_length_m real CHECK (queue_length_m IS NULL OR queue_length_m >= 0),
  queue_occupancy real CHECK (queue_occupancy IS NULL OR (queue_occupancy >= 0 AND queue_occupancy <= 1)),
  confidence real NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  detector text NOT NULL CHECK (detector IN ('yolo', 'motion')),
  frozen boolean NOT NULL DEFAULT false,
  quality text NOT NULL CHECK (quality IN ('estimated', 'simulated')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (window_end >= window_start)
);

CREATE INDEX camera_observations_camera_idx ON camera_observations (camera_id, window_end DESC);
