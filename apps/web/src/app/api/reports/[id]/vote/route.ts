import { z } from "zod";
import { ApiError, api, clientHash, clientIp, json, readJson } from "@/server/http";
import { rateLimit } from "@/server/rate-limit";
import { voteReport } from "@/server/repos/reports";

export const dynamic = "force-dynamic";
const schema = z.object({ kind: z.enum(["confirm", "dispute"]) });

export const POST = api<{ params: Promise<{ id: string }> }>("reports.vote", async (req, ctx) => {
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) throw new ApiError(404, "not_found", "Relato não encontrado");
  if (!rateLimit(`votes:${clientIp(req)}`, 30, 10 * 60_000)) throw new ApiError(429, "rate_limited", "Muitas requisições");
  const { kind } = schema.parse(await readJson(req, 200));
  const r = await voteReport(id, clientHash(req), kind);
  if (r === "not_found") throw new ApiError(404, "not_found", "Relato não encontrado ou expirado");
  if (r === "already_voted") throw new ApiError(409, "already_voted", "Você já avaliou este relato");
  if (r === "own_report") throw new ApiError(409, "own_report", "Não é possível avaliar o próprio relato");
  return json({ ok: true });
});
