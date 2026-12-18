import { SESSION_COOKIE } from "@/server/auth";
import { api, assertSameOrigin, json } from "@/server/http";

export const dynamic = "force-dynamic";
export const POST = api("admin.logout", async (req) => {
  assertSameOrigin(req);
  return json({ ok: true }, { headers: { "set-cookie": `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0` } });
});
