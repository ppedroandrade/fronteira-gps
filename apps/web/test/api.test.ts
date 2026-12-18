import { beforeAll, describe, expect, it } from "vitest";
import { query } from "@/server/db";
import { resetRateLimits } from "@/server/rate-limit";
import { createUser, ctx, grid, login, mid, req } from "./helpers";

const ADMIN = { email: "admin@teste.local", password: "senha-forte-123" };
const EDITOR = { email: "editor@teste.local", password: "senha-forte-456" };
let adminCookie = "";
let editorCookie = "";
let accessId = "";

const routes = () => import("@/app/api/routes/route");
const adminRestrictions = () => import("@/app/api/admin/restrictions/route");

beforeAll(async () => {
  resetRateLimits();
  await createUser(ADMIN.email, ADMIN.password, "admin");
  await createUser(EDITOR.email, EDITOR.password, "editor");
  adminCookie = await login(ADMIN.email, ADMIN.password);
  editorCookie = await login(EDITOR.email, EDITOR.password);
});

describe("saúde e metadados", () => {
  it("health reporta banco e malha simulada", async () => {
    const { GET } = await import("@/app/api/health/route");
    const res = await GET(req("/api/health"), undefined);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.db).toBe(true);
    expect(body.graph.loaded).toBe(true);
    expect(body.graph.kind).toBe("simulated");
    expect(res.headers.get("x-request-id")).toBeTruthy();
  });
});

describe("autenticação e permissões do painel", () => {
  it("rejeita senha errada sem revelar se o e-mail existe", async () => {
    const { POST } = await import("@/app/api/admin/login/route");
    const a = await POST(req("/api/admin/login", { method: "POST", json: { email: ADMIN.email, password: "x" } }), undefined);
    const b = await POST(req("/api/admin/login", { method: "POST", json: { email: "nao@existe.com", password: "x" } }), undefined);
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect((await a.json()).error.message).toBe((await b.json()).error.message);
  });

  it("rotas do painel exigem sessão", async () => {
    const { GET } = await adminRestrictions();
    expect((await GET(req("/api/admin/restrictions"), undefined)).status).toBe(401);
    expect((await GET(req("/api/admin/restrictions", { cookie: "fgps_session=forjado.assinatura" }), undefined)).status).toBe(401);
  });

  it("bloqueia escrita de outra origem (CSRF)", async () => {
    const { POST } = await adminRestrictions();
    const r = req("/api/admin/restrictions", { method: "POST", json: {}, cookie: adminCookie });
    r.headers.set("origin", "https://malicioso.example");
    expect((await POST(r, undefined)).status).toBe(403);
  });

  it("usuário desativado perde acesso mesmo com cookie válido", async () => {
    const id = await createUser("temp@teste.local", "senha-forte-789", "editor");
    const cookie = await login("temp@teste.local", "senha-forte-789");
    await query("UPDATE admin_users SET active=false WHERE id=$1", [id]);
    const { GET } = await adminRestrictions();
    expect((await GET(req("/api/admin/restrictions", { cookie }), undefined)).status).toBe(401);
  });

  it("editor não cria/valida acessos (somente admin)", async () => {
    const { POST } = await import("@/app/api/admin/accesses/route");
    const body = {
      slug: "x-teste",
      name: "X",
      direction: "to_brazil",
      entryPoint: grid(3, 9),
      bridgePoint: grid(3, 9),
    };
    expect((await POST(req("/api/admin/accesses", { method: "POST", json: body, cookie: editorCookie }), undefined)).status).toBe(403);
  });
});

describe("fluxo completo: acesso validado → rota → bloqueio → rota desvia", () => {
  it("admin cadastra acesso (pendente) e ele não vira rota operacional", async () => {
    const { POST } = await import("@/app/api/admin/accesses/route");
    const res = await POST(
      req("/api/admin/accesses", {
        method: "POST",
        cookie: adminCookie,
        json: {
          slug: "acesso-teste",
          name: "Acesso de teste",
          direction: "to_brazil",
          entryPoint: mid(grid(3, 8), grid(3, 9)),
          bridgePoint: grid(3, 9),
        },
      }),
      undefined,
    );
    expect(res.status).toBe(201);
    const { access } = await res.json();
    expect(access.status).toBe("pending_validation");
    accessId = access.id;

    const { POST: plan } = await routes();
    const r = await plan(req("/api/routes", { method: "POST", json: { origin: mid(grid(3, 0), grid(3, 1)), direction: "to_brazil" } }), undefined);
    const body = await r.json();
    expect(body.options).toHaveLength(0);
    expect(body.warnings.map((w: { code: string }) => w.code)).toContain("no_validated_access");
  });

  it("após validação, a rota segue pela Rua Simulada 3 e informa a natureza dos dados", async () => {
    const { PUT } = await import("@/app/api/admin/accesses/[id]/route");
    const res = await PUT(
      req(`/api/admin/accesses/${accessId}`, {
        method: "PUT",
        cookie: adminCookie,
        json: {
          slug: "acesso-teste",
          name: "Acesso de teste",
          direction: "to_brazil",
          entryPoint: mid(grid(3, 8), grid(3, 9)),
          bridgePoint: grid(3, 9),
          status: "validated",
          lastVerifiedAt: new Date().toISOString(),
        },
      }),
      ctx({ id: accessId }),
    );
    expect(res.status).toBe(200);

    const { POST: plan } = await routes();
    const r = await plan(req("/api/routes", { method: "POST", json: { origin: mid(grid(3, 0), grid(3, 1)), direction: "to_brazil" } }), undefined);
    expect(r.status).toBe(200);
    const body = await r.json();
    expect(body.graph.kind).toBe("simulated");
    expect(body.realtimeTraffic).toBe("unavailable");
    expect(body.basis).toBe("drive_only");
    const opt = body.options[0];
    expect(opt.available).toBe(true);
    expect(opt.driveTime.quality).toBe("estimated");
    expect(opt.queueWaitMinutes.quality).toBe("unavailable");
    expect(opt.totalIsPartial).toBe(true);
    const names = opt.route.steps.map((s: { roadName: string }) => s.roadName);
    expect(new Set(names)).toEqual(new Set(["Rua Simulada 3"]));
  });

  let restrictionId = "";

  it("restrição criada como pendente não afeta rotas", async () => {
    const { POST } = await adminRestrictions();
    const res = await POST(
      req("/api/admin/restrictions", {
        method: "POST",
        cookie: editorCookie,
        json: {
          title: "Cones na Rua Simulada 3",
          type: "closure",
          geometry: [grid(3, 4), grid(3, 5)],
          direction: "both",
          sourceType: "field_verification",
          sourceDetail: "Teste automatizado",
        },
      }),
      undefined,
    );
    expect(res.status).toBe(201);
    const { restriction } = await res.json();
    expect(restriction.status).toBe("pending_review");
    expect(restriction.match.matched).toBe(true);
    expect(restriction.match.blockedEdges).toBe(2);
    restrictionId = restriction.id;

    const { POST: plan } = await routes();
    const body = await (await plan(req("/api/routes", { method: "POST", json: { origin: mid(grid(3, 0), grid(3, 1)), direction: "to_brazil" } }), undefined)).json();
    expect(body.restrictionsInEffect).toBe(0);
  });

  it("ao ativar, a rota desvia do trecho bloqueado", async () => {
    const { POST } = await import("@/app/api/admin/restrictions/[id]/status/route");
    const res = await POST(
      req(`/api/admin/restrictions/${restrictionId}/status`, { method: "POST", cookie: editorCookie, json: { status: "active" } }),
      ctx({ id: restrictionId }),
    );
    expect(res.status).toBe(200);
    const { POST: plan } = await routes();
    const body = await (await plan(req("/api/routes", { method: "POST", json: { origin: mid(grid(3, 0), grid(3, 1)), direction: "to_brazil" } }), undefined)).json();
    expect(body.restrictionsInEffect).toBe(1);
    expect(body.restrictionsApplied).toBe(1);
    const coords: [number, number][] = body.options[0].route.coordinates;
    // Nenhum ponto da rota sobre o miolo do trecho bloqueado (entre colunas 4 e 5 da linha 3).
    const [a, b] = [grid(3, 4), grid(3, 5)];
    const onBlocked = coords.some(
      ([x, y]) => Math.abs(y - a[1]) < 1e-6 && x > a[0] + 1e-5 && x < b[0] - 1e-5,
    );
    expect(onBlocked).toBe(false);
    expect(body.options[0].route.steps.length).toBeGreaterThan(2);
  });

  it("restrição fora do horário não vale", async () => {
    const { PUT } = await import("@/app/api/admin/restrictions/[id]/route");
    await PUT(
      req(`/api/admin/restrictions/${restrictionId}`, {
        method: "PUT",
        cookie: editorCookie,
        json: {
          title: "Cones na Rua Simulada 3 (manhã)",
          type: "closure",
          geometry: [grid(3, 4), grid(3, 5)],
          direction: "both",
          startTime: "07:00",
          endTime: "09:00",
          status: "active",
          sourceType: "field_verification",
        },
      }),
      ctx({ id: restrictionId }),
    );
    const { POST: plan } = await routes();
    const morning = await (await plan(req("/api/routes", { method: "POST", json: { origin: mid(grid(3, 0), grid(3, 1)), direction: "to_brazil", at: "2026-12-18T08:00:00-03:00" } }), undefined)).json();
    const night = await (await plan(req("/api/routes", { method: "POST", json: { origin: mid(grid(3, 0), grid(3, 1)), direction: "to_brazil", at: "2026-12-18T21:00:00-03:00" } }), undefined)).json();
    expect(morning.restrictionsInEffect).toBe(1);
    expect(night.restrictionsInEffect).toBe(0);
  });

  it("registra auditoria das alterações", async () => {
    const rows = await query<{ action: string }>("SELECT action FROM audit_log WHERE entity='restriction' AND entity_id=$1", [restrictionId]);
    expect(rows.map((r) => r.action)).toEqual(expect.arrayContaining(["create", "set_status", "update"]));
  });

  it("editor não exclui; admin exclui", async () => {
    const { DELETE } = await import("@/app/api/admin/restrictions/[id]/route");
    expect((await DELETE(req(`/api/admin/restrictions/${restrictionId}`, { method: "DELETE", cookie: editorCookie }), ctx({ id: restrictionId }))).status).toBe(403);
    expect((await DELETE(req(`/api/admin/restrictions/${restrictionId}`, { method: "DELETE", cookie: adminCookie }), ctx({ id: restrictionId }))).status).toBe(200);
  });
});

describe("validação de entrada da API de rotas", () => {
  it("origem fora da área → 422", async () => {
    const { POST } = await routes();
    const r = await POST(req("/api/routes", { method: "POST", json: { origin: [-46.6, -23.5], direction: "to_brazil" } }), undefined);
    expect(r.status).toBe(422);
    expect((await r.json()).error.code).toBe("outside_operation_area");
  });
  it("corpo inválido → 400", async () => {
    const { POST } = await routes();
    expect((await POST(req("/api/routes", { method: "POST", json: { origin: "x" } }), undefined)).status).toBe(400);
    expect((await POST(req("/api/routes", { method: "POST", body: "{nope" }), undefined)).status).toBe(400);
  });
});

describe("relatos colaborativos", () => {
  it("cria relato anônimo não verificado, sem guardar IP", async () => {
    const { POST, GET } = await import("@/app/api/reports/route");
    const r = req("/api/reports", { method: "POST", json: { type: "cones", location: grid(2, 2), note: "cones na esquina" } });
    r.headers.set("x-forwarded-for", "203.0.113.7");
    const res = await POST(r, undefined);
    expect(res.status).toBe(201);
    const { report } = await res.json();
    expect(report.verified).toBe(false);
    const stored = await query<{ client_hash: string }>("SELECT client_hash FROM user_reports WHERE id=$1", [report.id]);
    expect(stored[0]!.client_hash).not.toContain("203.0.113.7");
    const list = await (await GET(req("/api/reports"), undefined)).json();
    expect(list.reports.some((x: { id: string }) => x.id === report.id)).toBe(true);

    const { POST: vote } = await import("@/app/api/reports/[id]/vote/route");
    const own = req(`/api/reports/${report.id}/vote`, { method: "POST", json: { kind: "confirm" } });
    own.headers.set("x-forwarded-for", "203.0.113.7");
    expect((await vote(own, ctx({ id: report.id }))).status).toBe(409);
    const other = () => {
      const v = req(`/api/reports/${report.id}/vote`, { method: "POST", json: { kind: "confirm" } });
      v.headers.set("x-forwarded-for", "198.51.100.9");
      return v;
    };
    expect((await vote(other(), ctx({ id: report.id }))).status).toBe(200);
    expect((await vote(other(), ctx({ id: report.id }))).status).toBe(409);
  });

  it("rejeita relato fora da área", async () => {
    const { POST } = await import("@/app/api/reports/route");
    expect((await POST(req("/api/reports", { method: "POST", json: { type: "cones", location: [0, 0] } }), undefined)).status).toBe(400);
  });
});

describe("ingestão de fontes autorizadas", () => {
  it("rejeita sem chave e aceita com chave cadastrada", async () => {
    const { POST } = await import("@/app/api/ingest/observations/route");
    const { hashApiKey } = await import("@/server/auth");
    const body = {
      kind: "queue",
      accessId,
      observation: { waitMinutes: 25, crossingMinutes: 8, quality: "real", source: "câmera X", observedAt: new Date().toISOString() },
    };
    expect((await POST(req("/api/ingest/observations", { method: "POST", json: body }), undefined)).status).toBe(401);
    await query("INSERT INTO data_sources (name, kind, api_key_hash) VALUES ('Teste', 'manual', $1)", [hashApiKey("chave-teste")]);
    const ok = req("/api/ingest/observations", { method: "POST", json: body });
    ok.headers.set("authorization", "Bearer chave-teste");
    expect((await POST(ok, undefined)).status).toBe(202);

    const { POST: plan } = await routes();
    const res = await (await plan(req("/api/routes", { method: "POST", json: { origin: mid(grid(3, 0), grid(3, 1)), direction: "to_brazil" } }), undefined)).json();
    expect(res.options[0].queueWaitMinutes.value).toBe(25);
    expect(res.options[0].queueWaitMinutes.quality).toBe("real");
    expect(res.options[0].totalIsPartial).toBe(false);
    expect(res.basis).toBe("total");
  });
});

describe("proteção de origem", () => {
  it("aceita sec-fetch-site same-origin sem Origin e recusa cross-site", async () => {
    const { POST } = await import("@/app/api/admin/logout/route");
    const ok = new Request("http://localhost:3000/api/admin/logout", {
      method: "POST",
      headers: { host: "localhost:3000", "sec-fetch-site": "same-origin" },
    });
    expect((await POST(ok, undefined)).status).toBe(200);
    const bad = new Request("http://localhost:3000/api/admin/logout", {
      method: "POST",
      headers: { host: "localhost:3000", "sec-fetch-site": "cross-site", origin: "http://localhost:3000" },
    });
    expect((await POST(bad, undefined)).status).toBe(403);
    const none = new Request("http://localhost:3000/api/admin/logout", { method: "POST", headers: { host: "localhost:3000" } });
    expect((await POST(none, undefined)).status).toBe(403);
  });
});
