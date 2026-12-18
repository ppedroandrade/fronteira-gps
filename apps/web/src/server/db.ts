import pg from "pg";
import { env } from "./env";
import { logger } from "./logger";

// Retorna timestamptz como string ISO (evita conversões implícitas de fuso).
pg.types.setTypeParser(1184, (v) => new Date(v).toISOString());

const g = globalThis as unknown as { __fronteiraPool?: pg.Pool };

export function pool(): pg.Pool {
  if (!g.__fronteiraPool) {
    g.__fronteiraPool = new pg.Pool({ connectionString: env().DATABASE_URL, max: 10 });
    g.__fronteiraPool.on("error", (err) => logger.error({ err }, "erro no pool do Postgres"));
  }
  return g.__fronteiraPool;
}

export async function query<T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  const res = await pool().query<T>(text, params);
  return res.rows;
}

export async function tx<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool().connect();
  try {
    await client.query("BEGIN");
    const out = await fn(client);
    await client.query("COMMIT");
    return out;
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}

export async function closePool() {
  if (g.__fronteiraPool) {
    await g.__fronteiraPool.end();
    g.__fronteiraPool = undefined;
  }
}
