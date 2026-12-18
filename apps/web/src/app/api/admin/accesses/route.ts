import { accessPointInputSchema } from "@fronteira/core";
import { api, audit, json, readJson, requireRole } from "@/server/http";
import { latestObservations, listAccesses, upsertAccess } from "@/server/repos/accesses";

export const dynamic = "force-dynamic";

export const GET = api("admin.accesses.list", async (req) => {
  await requireRole(req);
  const [accesses, obs] = await Promise.all([listAccesses(), latestObservations()]);
  return json({ accesses: accesses.map((a) => ({ ...a, latestObservation: obs.get(a.id) ?? null })) });
});

export const POST = api("admin.accesses.create", async (req) => {
  const s = await requireRole(req, ["admin"]);
  const input = accessPointInputSchema.parse(await readJson(req));
  const a = await upsertAccess(input);
  await audit(s.sub, "create", "access_point", a!.id, input);
  return json({ access: a }, { status: 201 });
});
