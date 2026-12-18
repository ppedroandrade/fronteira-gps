/**
 * Dados de TESTE E2E sobre a malha SIMULADA (test/fixtures/grid.osm.json).
 * Cria o admin de e2e e um acesso validado de teste. Nunca rodar em produção.
 */
import pg from "pg";
import { hashPassword } from "../src/server/auth";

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
  console.log("seed e2e pronto");
} finally {
  await client.end();
}
