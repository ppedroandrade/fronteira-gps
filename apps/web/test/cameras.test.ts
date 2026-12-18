import { beforeAll, describe, expect, it } from "vitest";
import { hashApiKey } from "@/server/auth";
import { query } from "@/server/db";
import { resetRateLimits } from "@/server/rate-limit";
import { createUser, ctx, login, req } from "./helpers";

const ADMIN = { email: "cam-admin@teste.local", password: "senha-forte-123" };
const EDITOR = { email: "cam-editor@teste.local", password: "senha-forte-456" };
let adminCookie = "";
let editorCookie = "";
let sourceId = "";
let accessId = "";
let cameraId = "";

const KEY = "chave-visao-teste";
const OTHER_KEY = "chave-outra-fonte";

const config = {
  countingLine: [
    [0.1, 0.5],
    [0.9, 0.5],
  ],
  inDirection: "to_brazil",
  queueLane: [
    [0.5, 0.95],
    [0.5, 0.05],
  ],
  queueLaneLengthM: 250,
};

const camerasRoute = () => import("@/app/api/admin/cameras/route");
const cameraRoute = () => import("@/app/api/admin/cameras/[id]/route");
const authRoute = () => import("@/app/api/admin/cameras/[id]/authorization/route");
const enabledRoute = () => import("@/app/api/admin/cameras/[id]/enabled/route");
const ingestCameras = () => import("@/app/api/ingest/cameras/route");
const ingestObs = () => import("@/app/api/ingest/camera-observations/route");
const publicCameras = () => import("@/app/api/cameras/route");

function withKey(r: Request, key: string) {
  r.headers.set("authorization", `Bearer ${key}`);
  return r;
}

const observation = (over: Record<string, unknown> = {}) => {
  const end = new Date();
  return {
    cameraId,
    windowStart: new Date(end.getTime() - 5 * 60_000).toISOString(),
    windowEnd: end.toISOString(),
    framesAnalyzed: 300,
    vehiclesCounted: { to_brazil: 41, to_paraguay: 12 },
    vehiclesByClass: { car: 38, motorcycle: 12, bus: 1, truck: 2 },
    stoppedVehicles: 9,
    queueLengthM: 180,
    queueOccupancy: 0.72,
    confidence: 0.7,
    detector: "yolo",
    frozen: false,
    quality: "estimated",
    ...over,
  };
};

async function setAuth(id: string, body: unknown, cookie = adminCookie) {
  const { POST } = await authRoute();
  return POST(req(`/api/admin/cameras/${id}/authorization`, { method: "POST", json: body, cookie }), ctx({ id }));
}
async function setEnabled(id: string, enabled: boolean, cookie = adminCookie) {
  const { POST } = await enabledRoute();
  return POST(req(`/api/admin/cameras/${id}/enabled`, { method: "POST", json: { enabled }, cookie }), ctx({ id }));
}
async function patch(id: string, body: unknown, cookie = adminCookie) {
  const { PATCH } = await cameraRoute();
  return PATCH(req(`/api/admin/cameras/${id}`, { method: "PATCH", json: body, cookie }), ctx({ id }));
}
async function postObs(body: unknown, key = KEY) {
  const { POST } = await ingestObs();
  return POST(withKey(req("/api/ingest/camera-observations", { method: "POST", json: body }), key), undefined);
}

beforeAll(async () => {
  resetRateLimits();
  await createUser(ADMIN.email, ADMIN.password, "admin");
  await createUser(EDITOR.email, EDITOR.password, "editor");
  adminCookie = await login(ADMIN.email, ADMIN.password);
  editorCookie = await login(EDITOR.email, EDITOR.password);
  sourceId = (
    await query<{ id: string }>(
      "INSERT INTO data_sources (name, kind, api_key_hash) VALUES ('Visão', 'camera_ai', $1) RETURNING id",
      [hashApiKey(KEY)],
    )
  )[0]!.id;
  await query("INSERT INTO data_sources (name, kind, api_key_hash) VALUES ('Outra', 'camera_ai', $1)", [hashApiKey(OTHER_KEY)]);
  accessId = (
    await query<{ id: string }>(
      `INSERT INTO access_points (slug, name, direction, entry_point, bridge_point, status)
       VALUES ('cam-acesso', 'Acesso câmera', 'to_brazil', ST_SetSRID(ST_MakePoint(-54.61,-25.517),4326),
               ST_SetSRID(ST_MakePoint(-54.609,-25.517),4326), 'validated') RETURNING id`,
    )
  )[0]!.id;
});

describe("registro de câmeras", () => {
  it("cadastra fonte como pendente de autorização e desabilitada", async () => {
    const { POST } = await camerasRoute();
    const res = await POST(
      req("/api/admin/cameras", {
        method: "POST",
        cookie: editorCookie,
        json: {
          slug: "cam-teste",
          name: "Câmera de teste",
          owner: "Dono Exemplo",
          side: "PY",
          viewDescription: "Fila sentido Brasil",
          accessId,
          sourcePageUrl: "https://exemplo.test/camera",
          cameraKind: "fixed",
          streamType: "rtsp",
          dataSourceId: sourceId,
          analysisConfig: config,
        },
      }),
      undefined,
    );
    expect(res.status).toBe(201);
    const { camera } = await res.json();
    cameraId = camera.id;
    expect(camera.authorizationStatus).toBe("pending_authorization");
    expect(camera.enabled).toBe(false);
    expect(camera.streamUrl).toBeNull();
  });

  it("recusa endereço de stream enquanto a autorização está pendente (422)", async () => {
    const res = await patch(cameraId, { streamUrl: "rtsp://camera.exemplo.test/live" });
    expect(res.status).toBe(422);
    expect((await res.json()).error.code).toBe("camera_not_authorized");
    const { POST } = await camerasRoute();
    const create = await POST(
      req("/api/admin/cameras", {
        method: "POST",
        cookie: adminCookie,
        json: { slug: "cam-com-url", name: "Com URL", owner: "Dono X", side: "BR", streamUrl: "rtsp://x.test/s" },
      }),
      undefined,
    );
    expect(create.status).toBe(422);
  });

  it("o banco também impede stream ou habilitação sem autorização", async () => {
    await expect(query("UPDATE cameras SET enabled = true WHERE id = $1", [cameraId])).rejects.toThrow();
    await expect(query("UPDATE cameras SET stream_url = 'rtsp://x.test/s' WHERE id = $1", [cameraId])).rejects.toThrow();
  });

  it("não habilita câmera pendente (409, com motivos)", async () => {
    const res = await setEnabled(cameraId, true);
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error.code).toBe("camera_cannot_be_enabled");
    expect(body.error.details.reasons.length).toBeGreaterThan(0);
  });

  it("somente admin registra autorização, e autorizar exige referência", async () => {
    expect((await setAuth(cameraId, { status: "authorized", ref: "E-mail do dono" }, editorCookie)).status).toBe(403);
    expect((await setAuth(cameraId, { status: "authorized" })).status).toBe(422);
  });

  it("após autorização + stream, admin habilita", async () => {
    const auth = await setAuth(cameraId, { status: "authorized", ref: "E-mail do dono, 18/12/2026", notes: "Contagem agregada" });
    expect(auth.status).toBe(200);
    const a = (await auth.json()).camera;
    expect(a.authorizationStatus).toBe("authorized");
    expect(a.authorizedByEmail).toBe(ADMIN.email);

    expect((await setEnabled(cameraId, true)).status).toBe(409); // ainda sem stream
    expect((await patch(cameraId, { streamUrl: "rtsp://camera.exemplo.test/live" })).status).toBe(200);
    expect((await setEnabled(cameraId, true, editorCookie)).status).toBe(403);
    const en = await setEnabled(cameraId, true);
    expect(en.status).toBe(200);
    expect((await en.json()).camera.enabled).toBe(true);
  });

  it("mudar o stream desabilita até nova habilitação", async () => {
    const res = await patch(cameraId, { streamUrl: "rtsp://camera.exemplo.test/live2" });
    expect((await res.json()).camera.enabled).toBe(false);
    expect((await setEnabled(cameraId, true)).status).toBe(200);
  });

  it("detalhe do painel traz observações recentes", async () => {
    const { GET } = await cameraRoute();
    const res = await GET(req(`/api/admin/cameras/${cameraId}`, { cookie: editorCookie }), ctx({ id: cameraId }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.camera.slug).toBe("cam-teste");
    expect(Array.isArray(body.observations)).toBe(true);
  });
});

describe("ingestão do serviço de visão", () => {
  it("lista só câmeras habilitadas da própria fonte", async () => {
    // Uma pendente da mesma fonte não aparece.
    await query(
      `INSERT INTO cameras (slug, name, owner, side, data_source_id) VALUES ('cam-pendente', 'Pendente', 'Dono Y', 'BR', $1)`,
      [sourceId],
    );
    const { GET } = await ingestCameras();
    expect((await GET(req("/api/ingest/cameras"), undefined)).status).toBe(401);
    const mine = await (await GET(withKey(req("/api/ingest/cameras"), KEY), undefined)).json();
    expect(mine.cameras.map((c: { slug: string }) => c.slug)).toEqual(["cam-teste"]);
    expect(mine.cameras[0]).toMatchObject({ streamType: "rtsp", streamUrl: "rtsp://camera.exemplo.test/live2", cameraKind: "fixed" });
    expect(mine.cameras[0].analysisConfig.inDirection).toBe("to_brazil");
    const other = await (await GET(withKey(req("/api/ingest/cameras"), OTHER_KEY), undefined)).json();
    expect(other.cameras).toEqual([]);
  });

  it("grava observação e deriva fila estimada com fonte e confiança", async () => {
    const res = await postObs(observation());
    expect(res.status).toBe(202);
    expect((await res.json()).queueObservationDerived).toBe(true);
    const q = await query<{ length_m: number; quality: string; source: string; confidence: number; data_source_id: string }>(
      "SELECT length_m, quality, source, confidence, data_source_id FROM queue_observations WHERE access_id = $1",
      [accessId],
    );
    expect(q).toHaveLength(1);
    expect(q[0]).toMatchObject({ length_m: 180, quality: "estimated", source: "camera:cam-teste", data_source_id: sourceId });
    expect(q[0]!.confidence).toBeCloseTo(0.7);
    const cam = await query<{ last_observation_at: string | null }>("SELECT last_observation_at FROM cameras WHERE id=$1", [cameraId]);
    expect(cam[0]!.last_observation_at).not.toBeNull();
  });

  it("fila aparece na rota pública com qualidade estimada", async () => {
    const { listAccesses, latestObservations } = await import("@/server/repos/accesses");
    expect((await listAccesses()).some((a) => a.id === accessId)).toBe(true);
    const obs = (await latestObservations()).get(accessId)!;
    expect(obs.confidence).toBeCloseTo(0.7);
    expect(obs.quality).toBe("estimated");
  });

  it("imagem congelada, baixa confiança ou dado simulado não viram fila", async () => {
    for (const over of [{ frozen: true }, { confidence: 0.3 }, { quality: "simulated" }, { queueLengthM: null }]) {
      const res = await postObs(observation(over));
      expect(res.status).toBe(202);
      expect((await res.json()).queueObservationDerived).toBe(false);
    }
    const q = await query("SELECT id FROM queue_observations WHERE access_id = $1", [accessId]);
    expect(q).toHaveLength(1);
    const all = await query("SELECT id FROM camera_observations WHERE camera_id = $1", [cameraId]);
    expect(all).toHaveLength(5);
  });

  it("recusa câmera de outra fonte, câmera pendente e corpo inválido", async () => {
    expect((await postObs(observation(), OTHER_KEY)).status).toBe(403);
    const pend = await query<{ id: string }>("SELECT id FROM cameras WHERE slug = 'cam-pendente'");
    expect((await postObs(observation({ cameraId: pend[0]!.id }))).status).toBe(403);
    expect((await postObs(observation({ confidence: 2 }))).status).toBe(400);
    expect((await postObs(observation(), "chave-errada")).status).toBe(401);
  });
});

describe("API pública de câmeras", () => {
  it("lista só habilitadas, com métricas e sem endereço do stream", async () => {
    const { GET } = await publicCameras();
    const res = await GET(req("/api/cameras"), undefined);
    const text = await res.text();
    expect(text).not.toContain("rtsp://");
    expect(text).not.toMatch(/stream/i);
    const body = JSON.parse(text);
    expect(body.cameras).toHaveLength(1);
    expect(body.cameras[0]).toMatchObject({ name: "Câmera de teste", owner: "Dono Exemplo", side: "PY" });
    expect(body.cameras[0].latest.quality).toBeDefined();
    expect(typeof body.cameras[0].latest.confidence).toBe("number");
  });
});

describe("revogação", () => {
  it("revogar desabilita, apaga o stream e bloqueia a ingestão", async () => {
    const res = await setAuth(cameraId, { status: "revoked", ref: "E-mail do dono", notes: "Dono pediu para parar" });
    expect(res.status).toBe(200);
    const cam = (await res.json()).camera;
    expect(cam.enabled).toBe(false);
    expect(cam.streamUrl).toBeNull();
    expect(cam.authorizationStatus).toBe("revoked");
    expect((await postObs(observation())).status).toBe(403);
    const { GET } = await ingestCameras();
    expect((await (await GET(withKey(req("/api/ingest/cameras"), KEY), undefined)).json()).cameras).toEqual([]);
    const pub = await (await (await publicCameras()).GET(req("/api/cameras"), undefined)).json();
    expect(pub.cameras).toEqual([]);
  });

  it("registra auditoria de autorização e habilitação", async () => {
    const rows = await query<{ action: string }>(
      "SELECT action FROM audit_log WHERE entity = 'camera' AND entity_id = $1 ORDER BY created_at",
      [cameraId],
    );
    const actions = rows.map((r) => r.action);
    expect(actions).toContain("set_authorization");
    expect(actions).toContain("enable");
  });

  it("editor não exclui; admin exclui", async () => {
    const { DELETE } = await cameraRoute();
    expect((await DELETE(req(`/api/admin/cameras/${cameraId}`, { method: "DELETE", cookie: editorCookie }), ctx({ id: cameraId }))).status).toBe(403);
    expect((await DELETE(req(`/api/admin/cameras/${cameraId}`, { method: "DELETE", cookie: adminCookie }), ctx({ id: cameraId }))).status).toBe(200);
  });
});
