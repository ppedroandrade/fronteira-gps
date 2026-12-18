import { api, json, requireRole } from "@/server/http";
import { allReports } from "@/server/repos/reports";

export const dynamic = "force-dynamic";
export const GET = api("admin.reports.list", async (req) => {
  await requireRole(req);
  return json({ reports: await allReports() });
});
