import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type pg from "pg";

/** Executa migrações SQL pendentes em ordem, cada uma em transação. */
export async function migrate(client: pg.Pool | pg.Client, dir: string, log = console.log): Promise<string[]> {
  await client.query(
    "CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
  );
  const applied = new Set(
    (await client.query<{ version: string }>("SELECT version FROM schema_migrations")).rows.map((r) => r.version),
  );
  const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
  const done: string[] = [];
  for (const f of files) {
    if (applied.has(f)) continue;
    const sql = await readFile(path.join(dir, f), "utf8");
    await client.query("BEGIN");
    try {
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations (version) VALUES ($1)", [f]);
      await client.query("COMMIT");
      log(`migração aplicada: ${f}`);
      done.push(f);
    } catch (e) {
      await client.query("ROLLBACK");
      throw new Error(`falha na migração ${f}: ${(e as Error).message}`);
    }
  }
  return done;
}
