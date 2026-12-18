import { randomUUID, createHash } from "node:crypto";
import { ZodError } from "zod";
import { readCookie, SESSION_COOKIE, verifySessionToken, type Role, type Session } from "./auth";
import { query } from "./db";
import { reportSalt } from "./env";
import { logger } from "./logger";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export function json(data: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set("content-type", "application/json; charset=utf-8");
  if (!headers.has("cache-control")) headers.set("cache-control", "no-store");
  return new Response(JSON.stringify(data), { ...init, headers });
}

type Handler<C> = (req: Request, ctx: C, meta: { requestId: string }) => Promise<Response>;

/** Envolve um route handler com request id, log estruturado e erros padronizados. */
export function api<C = unknown>(name: string, fn: Handler<C>) {
  return async (req: Request, ctx: C): Promise<Response> => {
    const requestId = req.headers.get("x-request-id") ?? randomUUID();
    const started = performance.now();
    let res: Response;
    try {
      res = await fn(req, ctx, { requestId });
    } catch (e) {
      res = toErrorResponse(e, requestId, name);
    }
    res.headers.set("x-request-id", requestId);
    logger.info(
      { requestId, route: name, method: req.method, status: res.status, ms: Math.round(performance.now() - started) },
      "request",
    );
    return res;
  };
}

function toErrorResponse(e: unknown, requestId: string, route: string): Response {
  if (e instanceof ApiError) {
    return json({ error: { code: e.code, message: e.message, details: e.details } }, { status: e.status });
  }
  if (e instanceof ZodError) {
    return json(
      {
        error: {
          code: "validation_error",
          message: "Dados inválidos",
          details: e.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
        },
      },
      { status: 400 },
    );
  }
  logger.error({ err: e, requestId, route }, "erro não tratado");
  return json({ error: { code: "internal_error", message: "Erro interno", requestId } }, { status: 500 });
}

export async function readJson(req: Request, maxBytes = 200_000): Promise<unknown> {
  const text = await req.text();
  if (text.length > maxBytes) throw new ApiError(413, "payload_too_large", "Corpo da requisição muito grande");
  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError(400, "invalid_json", "JSON inválido");
  }
}

/** Sessão do painel; valida assinatura, expiração e se o usuário segue ativo. */
export async function getSession(req: Request): Promise<Session | null> {
  const s = verifySessionToken(readCookie(req.headers.get("cookie"), SESSION_COOKIE));
  if (!s) return null;
  const rows = await query<{ active: boolean; role: Session["role"] }>(
    "SELECT active, role FROM admin_users WHERE id = $1",
    [s.sub],
  );
  const u = rows[0];
  if (!u || !u.active) return null;
  return { ...s, role: u.role };
}

/**
 * Exige sessão com papel suficiente. Em métodos que alteram estado, exige
 * também mesma origem (proteção CSRF além do cookie SameSite=Strict).
 */
export async function requireRole(req: Request, roles: Role[] = ["admin", "editor"]): Promise<Session> {
  if (req.method !== "GET" && req.method !== "HEAD") assertSameOrigin(req);
  const s = await getSession(req);
  if (!s) throw new ApiError(401, "unauthorized", "Faça login no painel");
  if (!roles.includes(s.role)) throw new ApiError(403, "forbidden", "Permissão insuficiente");
  return s;
}

export function assertSameOrigin(req: Request) {
  // Origin é a fonte principal; Referer cobre navegadores/configurações que o omitem.
  const origin = req.headers.get("origin") ?? req.headers.get("referer");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const fetchSite = req.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    throw new ApiError(403, "bad_origin", "Origem não permitida");
  }
  // Cabeçalho definido pelo navegador (não forjável por páginas de terceiros).
  if (fetchSite === "same-origin" && !req.headers.get("origin")) return;
  if (!origin || !host) throw new ApiError(403, "bad_origin", "Origem ausente");
  try {
    if (new URL(origin).host !== host) throw new ApiError(403, "bad_origin", "Origem não permitida");
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(403, "bad_origin", "Origem inválida");
  }
}

export function clientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
}

/** Hash diário e salgado do cliente: limita abuso sem guardar IP. */
export function clientHash(req: Request, now = new Date()): string {
  const day = now.toISOString().slice(0, 10);
  return createHash("sha256")
    .update(`${reportSalt()}|${day}|${clientIp(req)}|${req.headers.get("user-agent") ?? ""}`)
    .digest("hex")
    .slice(0, 32);
}

export async function audit(actorId: string | null, action: string, entity: string, entityId: string | null, details?: unknown) {
  await query("INSERT INTO audit_log (actor_id, action, entity, entity_id, details) VALUES ($1,$2,$3,$4,$5)", [
    actorId,
    action,
    entity,
    entityId,
    details === undefined ? null : JSON.stringify(details),
  ]);
}
