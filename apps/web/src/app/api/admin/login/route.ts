import { z } from "zod";
import { createSessionToken, SESSION_COOKIE, SESSION_TTL_S, verifyPassword } from "@/server/auth";
import { ApiError, api, assertSameOrigin, audit, clientIp, json, readJson } from "@/server/http";
import { rateLimit } from "@/server/rate-limit";
import { findAdminByEmail, touchLogin } from "@/server/repos/misc";

export const dynamic = "force-dynamic";
const schema = z.object({ email: z.email(), password: z.string().min(1).max(200) });

// Hash fixo para igualar o tempo de resposta quando o e-mail não existe.
const DUMMY = "scrypt$AAAAAAAAAAAAAAAAAAAAAA==$" + "A".repeat(86) + "==";

export const POST = api("admin.login", async (req) => {
  assertSameOrigin(req);
  if (!rateLimit(`login:${clientIp(req)}`, 10, 15 * 60_000)) {
    throw new ApiError(429, "rate_limited", "Muitas tentativas. Aguarde 15 minutos.");
  }
  const { email, password } = schema.parse(await readJson(req, 1_000));
  const user = await findAdminByEmail(email);
  const ok = await verifyPassword(password, user?.password_hash ?? DUMMY);
  if (!user || !ok || !user.active) {
    await audit(null, "login_failed", "admin_user", null, { email });
    throw new ApiError(401, "invalid_credentials", "E-mail ou senha inválidos");
  }
  await touchLogin(user.id);
  await audit(user.id, "login", "admin_user", user.id);
  const token = createSessionToken({ sub: user.id, email: user.email, role: user.role });
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return json(
    { user: { email: user.email, role: user.role } },
    {
      headers: {
        "set-cookie": `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_TTL_S}${secure}`,
      },
    },
  );
});
