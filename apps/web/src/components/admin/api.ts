"use client";

/** Erro padronizado da API ({ error: { code, message, details } }). */
export class AdminApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details: Array<{ path: string; message: string }> = [],
    /** Detalhes brutos quando não são erros por campo (ex.: { reasons: [...] }). */
    public raw: unknown = null,
  ) {
    super(message);
  }
  /** Erros por campo (primeiro segmento do caminho). */
  fieldErrors(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const d of this.details) {
      const key = d.path.split(".")[0] || "_";
      if (!out[key]) out[key] = d.message;
    }
    return out;
  }
}

export async function adminFetch<T = unknown>(
  url: string,
  init: { method?: string; json?: unknown; redirectOn401?: boolean } = {},
): Promise<T> {
  const res = await fetch(url, {
    method: init.method ?? "GET",
    credentials: "same-origin",
    headers: init.json !== undefined ? { "content-type": "application/json" } : undefined,
    body: init.json !== undefined ? JSON.stringify(init.json) : undefined,
    cache: "no-store",
  });
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  if (!res.ok) {
    if (res.status === 401 && init.redirectOn401 !== false && typeof window !== "undefined") {
      window.location.href = "/admin/login";
    }
    const err = (body as { error?: { code?: string; message?: string; details?: unknown } } | null)?.error;
    throw new AdminApiError(
      res.status,
      err?.code ?? "http_error",
      err?.message ?? `Erro ${res.status}`,
      Array.isArray(err?.details) ? (err!.details as Array<{ path: string; message: string }>) : [],
      err?.details ?? null,
    );
  }
  return body as T;
}

export const errorMessage = (e: unknown) =>
  e instanceof AdminApiError ? e.message : e instanceof Error ? e.message : "Erro inesperado";
