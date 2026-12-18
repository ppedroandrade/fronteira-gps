import path from "node:path";
import { afterAll, beforeAll } from "vitest";
import { closePool, pool } from "@/server/db";
import { migrate } from "@/server/migrate";

beforeAll(async () => {
  const p = pool();
  await p.query("DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;");
  await migrate(p, path.resolve(import.meta.dirname, "../migrations"), () => {});
});

afterAll(async () => {
  await closePool();
});
