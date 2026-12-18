/**
 * Cria uma fonte de dados para ingestão (ex.: serviço de visão das câmeras) e imprime
 * a chave UMA vez. Só o hash fica no banco.
 * Uso: pnpm source:create --name "Serviço de visão" [--kind camera_ai|partner|manual]
 */
import { randomBytes } from "node:crypto";
import { parseArgs } from "node:util";
import pg from "pg";
import { hashApiKey } from "../src/server/auth";

const { values } = parseArgs({ options: { name: { type: "string" }, kind: { type: "string", default: "camera_ai" } } });
if (!values.name || !["camera_ai", "partner", "manual"].includes(values.kind!)) {
  console.error('Uso: pnpm source:create --name "Serviço de visão" [--kind camera_ai|partner|manual]');
  process.exit(1);
}
const key = `fgps_${randomBytes(24).toString("base64url")}`;
const client = new pg.Client({ connectionString: process.env.DATABASE_URL ?? "postgres://fronteira:fronteira@localhost:5432/fronteira" });
await client.connect();
const { rows } = await client.query<{ id: string }>(
  "INSERT INTO data_sources (name, kind, api_key_hash) VALUES ($1,$2,$3) RETURNING id",
  [values.name, values.kind, hashApiKey(key)],
);
await client.end();
console.log(`Fonte criada: ${rows[0]!.id} (${values.name}, ${values.kind})`);
console.log(`Chave (guarde agora, não será mostrada de novo): ${key}`);
