/**
 * Seed de DESENVOLVIMENTO (idempotente).
 *
 * Cadastra apenas os dois sentidos da Ponte Internacional da Amizade como
 * acessos PENDENTES DE VALIDAÇÃO. As coordenadas são APROXIMADAS e precisam ser
 * conferidas em campo antes de marcar o acesso como "validated" no painel.
 *
 * Não cadastra restrições, filas, câmeras ou trânsito: nada de dados fictícios.
 *
 * Uso: pnpm db:seed:dev [--with-admin]   (admin via ADMIN_EMAIL / ADMIN_PASSWORD)
 */
import { parseArgs } from "node:util";
import pg from "pg";
import { hashPassword } from "../src/server/auth";

const { values } = parseArgs({ options: { "with-admin": { type: "boolean", default: false } } });

const APPROX_NOTE =
  "COORDENADAS APROXIMADAS, NÃO VERIFICADAS. Validar em campo (ponto de entrada, sentido de chegada e " +
  "cabeceira) antes de mudar o status para 'validated'.";

// Cabeceiras aproximadas da ponte (não verificadas).
const PY_HEAD: [number, number] = [-54.6045, -25.5093];
const BR_HEAD: [number, number] = [-54.5945, -25.511];

const accesses = [
  {
    slug: "ponte-amizade-sentido-brasil",
    name: "Ponte da Amizade — sentido Brasil (acesso principal)",
    description: "Entrada pela cabeceira paraguaia (Ciudad del Este) em direção a Foz do Iguaçu.",
    direction: "to_brazil",
    entry: PY_HEAD,
    bridge: BR_HEAD,
  },
  {
    slug: "ponte-amizade-sentido-paraguai",
    name: "Ponte da Amizade — sentido Paraguai (acesso principal)",
    description: "Entrada pela cabeceira brasileira (Foz do Iguaçu) em direção a Ciudad del Este.",
    direction: "to_paraguay",
    entry: BR_HEAD,
    bridge: PY_HEAD,
  },
];

const client = new pg.Client({
  connectionString: process.env.DATABASE_URL ?? "postgres://fronteira:fronteira@localhost:5432/fronteira",
});
await client.connect();
try {
  for (const a of accesses) {
    const res = await client.query(
      `INSERT INTO access_points (slug, name, description, direction, entry_point, bridge_point, status, notes)
       VALUES ($1,$2,$3,$4,ST_SetSRID(ST_MakePoint($5,$6),4326),ST_SetSRID(ST_MakePoint($7,$8),4326),
               'pending_validation',$9)
       ON CONFLICT (slug) DO NOTHING RETURNING id`,
      [a.slug, a.name, a.description, a.direction, a.entry[0], a.entry[1], a.bridge[0], a.bridge[1], APPROX_NOTE],
    );
    console.log(res.rowCount ? `acesso criado (pendente): ${a.slug}` : `acesso já existe, mantido: ${a.slug}`);
  }

  if (values["with-admin"]) {
    const email = process.env.ADMIN_EMAIL;
    const password = process.env.ADMIN_PASSWORD;
    if (!email || !password || password.length < 12) {
      throw new Error("--with-admin exige ADMIN_EMAIL e ADMIN_PASSWORD (mín. 12 caracteres)");
    }
    await client.query(
      `INSERT INTO admin_users (email, password_hash, role) VALUES ($1,$2,'admin')
       ON CONFLICT (email) DO NOTHING`,
      [email.toLowerCase(), await hashPassword(password)],
    );
    console.log(`admin pronto: ${email}`);
  }

  console.log(
    "\nLembrete: o acesso lateral pela região do Shopping China NÃO foi cadastrado. " +
      "Cadastre-o no painel (/admin) somente após validação em campo do trajeto e dos sentidos de circulação.",
  );
} finally {
  await client.end();
}
