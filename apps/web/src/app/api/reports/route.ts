import { reportInputSchema } from "@fronteira/core";
import { ApiError, api, clientHash, clientIp, json, readJson } from "@/server/http";
import { rateLimit } from "@/server/rate-limit";
import { activeReports, createReport, recentReportsBy } from "@/server/repos/reports";

export const dynamic = "force-dynamic";

export const GET = api("reports.list", async () => json({ reports: await activeReports() }));

/** Relato anônimo. Não altera rotas: aparece como "não verificado" até moderação. */
export const POST = api("reports.create", async (req) => {
  if (!rateLimit(`reports:${clientIp(req)}`, 5, 10 * 60_000)) {
    throw new ApiError(429, "rate_limited", "Muitos relatos em pouco tempo. Tente mais tarde.");
  }
  const input = reportInputSchema.parse(await readJson(req, 2_000));
  const hash = clientHash(req);
  if ((await recentReportsBy(hash, 60)) >= 10) {
    throw new ApiError(429, "rate_limited", "Limite de relatos por hora atingido.");
  }
  return json({ report: await createReport(input, hash) }, { status: 201 });
});
