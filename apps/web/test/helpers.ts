import { hashPassword } from "@/server/auth";
import { query } from "@/server/db";

export const BASE = "http://localhost:3000";

export function req(path: string, init: RequestInit & { json?: unknown; cookie?: string } = {}): Request {
  const headers = new Headers(init.headers);
  headers.set("host", "localhost:3000");
  if (init.method && init.method !== "GET") headers.set("origin", BASE);
  if (init.json !== undefined) headers.set("content-type", "application/json");
  if (init.cookie) headers.set("cookie", init.cookie);
  return new Request(BASE + path, { ...init, headers, body: init.json !== undefined ? JSON.stringify(init.json) : init.body });
}

export const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) });

export async function createUser(email: string, password: string, role: "admin" | "editor") {
  const rows = await query<{ id: string }>(
    "INSERT INTO admin_users (email, password_hash, role) VALUES ($1,$2,$3) RETURNING id",
    [email, await hashPassword(password), role],
  );
  return rows[0]!.id;
}

export async function login(email: string, password: string): Promise<string> {
  const { POST } = await import("@/app/api/admin/login/route");
  const res = await POST(req("/api/admin/login", { method: "POST", json: { email, password } }), undefined);
  if (res.status !== 200) throw new Error(`login falhou: ${res.status}`);
  return res.headers.get("set-cookie")!.split(";")[0]!;
}

/** Coordenada de um nó da grade sintética (linha r, coluna c). */
export const grid = (r: number, c: number): [number, number] => [-54.62 + c * 0.001, -25.52 + r * 0.0009];
export const mid = (a: [number, number], b: [number, number]): [number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
