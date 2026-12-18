-- Fronteira GPS: esquema inicial
CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE admin_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('admin', 'editor')),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz
);

-- Restrições locais de trânsito (bloqueios, sentido único, conversões proibidas).
CREATE TABLE restrictions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  road_name text,
  type text NOT NULL CHECK (type IN ('closure', 'one_way', 'turn_ban')),
  geom geometry(LineString, 4326) NOT NULL,
  direction text NOT NULL CHECK (direction IN ('both', 'forward', 'backward')),
  days_of_week smallint[] NOT NULL DEFAULT '{}',
  start_time text CHECK (start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  end_time text CHECK (end_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  valid_from timestamptz,
  valid_until timestamptz,
  timezone text NOT NULL DEFAULT 'America/Asuncion',
  status text NOT NULL DEFAULT 'pending_review' CHECK (status IN ('active', 'inactive', 'pending_review')),
  source_type text NOT NULL CHECK (source_type IN ('field_verification', 'official', 'traffic_agent', 'user_report', 'camera', 'other')),
  source_detail text,
  last_verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES admin_users(id),
  updated_by uuid REFERENCES admin_users(id),
  CHECK ((start_time IS NULL) = (end_time IS NULL)),
  CHECK (valid_from IS NULL OR valid_until IS NULL OR valid_from < valid_until)
);
CREATE INDEX restrictions_geom_idx ON restrictions USING gist (geom);
CREATE INDEX restrictions_status_idx ON restrictions (status);

-- Acessos à ponte (principal, lateral...). Só "validated" vira rota operacional.
CREATE TABLE access_points (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  description text,
  direction text NOT NULL CHECK (direction IN ('to_brazil', 'to_paraguay')),
  entry_point geometry(Point, 4326) NOT NULL,
  entry_bearing real CHECK (entry_bearing >= 0 AND entry_bearing < 360),
  bridge_point geometry(Point, 4326) NOT NULL,
  status text NOT NULL DEFAULT 'pending_validation' CHECK (status IN ('validated', 'pending_validation', 'disabled')),
  last_verified_at timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Fontes de dados autorizadas a enviar observações (câmeras/IA, parceiros).
CREATE TABLE data_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('camera_ai', 'partner', 'manual')),
  api_key_hash text NOT NULL UNIQUE,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Observações de fila / final da fila / tempo de travessia.
CREATE TABLE queue_observations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  access_id uuid NOT NULL REFERENCES access_points(id) ON DELETE CASCADE,
  queue_end geometry(Point, 4326),
  queue_end_bearing real CHECK (queue_end_bearing >= 0 AND queue_end_bearing < 360),
  length_m real CHECK (length_m >= 0),
  wait_minutes real CHECK (wait_minutes >= 0),
  crossing_minutes real CHECK (crossing_minutes >= 0),
  quality text NOT NULL CHECK (quality IN ('real', 'estimated', 'simulated')),
  source text NOT NULL,
  observed_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES admin_users(id),
  data_source_id uuid REFERENCES data_sources(id)
);
CREATE INDEX queue_observations_access_idx ON queue_observations (access_id, observed_at DESC);

-- Condição de trânsito por trecho (cores do mapa). Alimentada por fontes autorizadas.
CREATE TABLE segment_conditions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  geom geometry(LineString, 4326) NOT NULL,
  level text NOT NULL CHECK (level IN ('fluid', 'moderate', 'heavy', 'congested', 'blocked')),
  avg_speed_kmh real,
  quality text NOT NULL CHECK (quality IN ('real', 'estimated', 'simulated')),
  source text NOT NULL,
  data_source_id uuid REFERENCES data_sources(id),
  observed_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX segment_conditions_geom_idx ON segment_conditions USING gist (geom);
CREATE INDEX segment_conditions_expires_idx ON segment_conditions (expires_at);

-- Câmeras públicas ou autorizadas. stream_url nunca é exposto publicamente.
CREATE TABLE cameras (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  location geometry(Point, 4326) NOT NULL,
  access_id uuid REFERENCES access_points(id),
  operator text NOT NULL,
  authorization_ref text NOT NULL,
  stream_url text,
  status text NOT NULL DEFAULT 'registered' CHECK (status IN ('registered', 'active', 'inactive')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Relatos colaborativos anônimos.
CREATE TABLE user_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL CHECK (type IN ('accident', 'road_blocked', 'cones', 'traffic_change', 'enforcement', 'congestion')),
  location geometry(Point, 4326) NOT NULL,
  note text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'confirmed', 'dismissed', 'promoted', 'expired')),
  client_hash text NOT NULL,
  confirmations integer NOT NULL DEFAULT 0,
  disputes integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  moderated_by uuid REFERENCES admin_users(id),
  moderated_at timestamptz,
  promoted_restriction_id uuid REFERENCES restrictions(id)
);
CREATE INDEX user_reports_active_idx ON user_reports (status, expires_at);
CREATE INDEX user_reports_geom_idx ON user_reports USING gist (location);

CREATE TABLE report_votes (
  report_id uuid NOT NULL REFERENCES user_reports(id) ON DELETE CASCADE,
  client_hash text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('confirm', 'dispute')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (report_id, client_hash)
);

CREATE TABLE audit_log (
  id bigserial PRIMARY KEY,
  actor_id uuid REFERENCES admin_users(id),
  action text NOT NULL,
  entity text NOT NULL,
  entity_id text,
  details jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_log_entity_idx ON audit_log (entity, entity_id, created_at DESC);
