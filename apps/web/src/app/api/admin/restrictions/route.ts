import { RESTRICTION_STATUSES, restrictionInputSchema } from "@fronteira/core";
import { z } from "zod";
import { withMatchInfo } from "@/server/admin-restrictions";
import { api, audit, json, readJson, requireRole } from "@/server/http";
import { createRestriction, listRestrictions } from "@/server/repos/restrictions";
import { invalidateRestrictions } from "@/server/routing-service";

export const dynamic = "force-dynamic";

export const GET = api("admin.restrictions.list", async (req) => {
  await requireRole(req);
  const status = z.enum(RESTRICTION_STATUSES).optional().parse(new URL(req.url).searchParams.get("status") ?? undefined);
  const list = await listRestrictions({ status });
  return json({ restrictions: await Promise.all(list.map((r) => withMatchInfo(r))) });
});

export const POST = api("admin.restrictions.create", async (req) => {
  const s = await requireRole(req);
  const input = restrictionInputSchema.parse(await readJson(req));
  const r = await createRestriction(input, s.sub);
  await audit(s.sub, "create", "restriction", r.id, { title: r.title, status: r.status });
  invalidateRestrictions();
  return json({ restriction: await withMatchInfo(r) }, { status: 201 });
});
