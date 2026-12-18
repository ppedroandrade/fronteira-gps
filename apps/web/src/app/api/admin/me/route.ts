import { ApiError, api, getSession, json } from "@/server/http";

export const dynamic = "force-dynamic";
export const GET = api("admin.me", async (req) => {
  const s = await getSession(req);
  if (!s) throw new ApiError(401, "unauthorized", "Não autenticado");
  return json({ user: { email: s.email, role: s.role } });
});
