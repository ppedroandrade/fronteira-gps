import { api, json, requireRole } from "@/server/http";
import { query } from "@/server/db";

export const dynamic = "force-dynamic";

/** Fontes de ingestão cadastradas (sem a chave). Criação via `pnpm source:create`. */
export const GET = api("admin.data_sources.list", async (req) => {
  await requireRole(req);
  const sources = await query<{ id: string; name: string; kind: string; active: boolean; created_at: string }>(
    "SELECT id, name, kind, active, created_at FROM data_sources ORDER BY created_at",
  );
  return json({ sources: sources.map((s) => ({ id: s.id, name: s.name, kind: s.kind, active: s.active, createdAt: s.created_at })) });
});
