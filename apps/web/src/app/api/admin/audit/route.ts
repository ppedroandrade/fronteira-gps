import { api, json, requireRole } from "@/server/http";
import { listAudit } from "@/server/repos/misc";

export const dynamic = "force-dynamic";
export const GET = api("admin.audit", async (req) => {
  await requireRole(req, ["admin"]);
  return json({ entries: await listAudit() });
});
