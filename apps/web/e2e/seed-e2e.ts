/**
 * Dados de TESTE E2E sobre a malha SIMULADA (test/fixtures/grid.osm.json).
 * Cria o admin de e2e, um acesso validado de teste e uma câmera SIMULADA autorizada
 * (vídeo local) com uma fonte de ingestão de teste. Nunca rodar em produção.
 */
import pg from "pg";
import { hashApiKey, hashPassword } from "../src/server/auth";

const email = process.env.E2E_ADMIN_EMAIL ?? "e2e-admin@fronteira.test";
const password = process.env.E2E_ADMIN_PASSWORD ?? "e2e-senha-forte-123";

const client = new pg.Client({
  connectionString: process.env.DATABASE_URL ?? "postgres://fronteira:fronteira@localhost:5432/fronteira_e2e",
});
await client.connect();
try {
  await client.query(
    `INSERT INTO admin_users (email, password_hash, role) VALUES ($1,$2,'admin')
     ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash, active = true`,
    [email.toLowerCase(), await hashPassword(password)],
  );
  await client.query(
    `INSERT INTO access_points (slug, name, description, direction, entry_point, bridge_point, status, notes, last_verified_at)
     VALUES ('e2e-acesso-teste', 'Acesso de teste (SIMULADO)', 'Somente para testes automatizados na malha simulada.',
             'to_brazil', ST_SetSRID(ST_MakePoint(-54.6115,-25.5173),4326), ST_SetSRID(ST_MakePoint(-54.611,-25.5173),4326),
             'validated', 'Dados de teste sobre malha simulada.', now())
     ON CONFLICT (slug) DO NOTHING`,
  );
  // Fonte de ingestão de teste (chave conhecida, só para e2e) e câmera simulada.
  const visionKey = process.env.E2E_VISION_KEY ?? "e2e-chave-visao";
  await client.query(
    `INSERT INTO data_sources (name, kind, api_key_hash) VALUES ('Serviço de visão (TESTE e2e)', 'camera_ai', $1)
     ON CONFLICT (api_key_hash) DO NOTHING`,
    [hashApiKey(visionKey)],
  );
  await client.query(
    `INSERT INTO cameras (slug, name, owner, side, view_description, location, access_id, camera_kind, stream_type,
       stream_url, authorization_status, authorization_ref, authorization_notes, authorized_at, enabled,
       data_source_id, analysis_config)
     VALUES ('e2e-camera-simulada', 'Câmera de teste (SIMULADA)', 'Teste', 'PY', 'Vídeo sintético para testes.',
       ST_SetSRID(ST_MakePoint(-54.6112,-25.5170),4326),
       (SELECT id FROM access_points WHERE slug = 'e2e-acesso-teste'), 'fixed', 'file',
       'file:///fixtures/simulated.mp4', 'authorized', 'TESTE — câmera simulada', 'Somente testes automatizados.',
       now(), true, (SELECT id FROM data_sources WHERE api_key_hash = $1), $2::jsonb)
     ON CONFLICT (slug) DO NOTHING`,
    [
      hashApiKey(visionKey),
      JSON.stringify({
        countingLine: [[0, 0.5], [1, 0.5]],
        inDirection: "to_brazil",
        queueLane: [[0.5, 1], [0.5, 0]],
        queueLaneLengthM: 200,
      }),
    ],
  );
  console.log("seed e2e pronto");
} finally {
  await client.end();
}
