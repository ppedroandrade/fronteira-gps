import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { migrate } from "../src/server/migrate";

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "migrations");
const client = new pg.Client({
  connectionString: process.env.DATABASE_URL ?? "postgres://fronteira:fronteira@localhost:5432/fronteira",
});
await client.connect();
try {
  const done = await migrate(client, dir);
  console.log(done.length ? `${done.length} migração(ões) aplicada(s).` : "Banco já atualizado.");
} finally {
  await client.end();
}
