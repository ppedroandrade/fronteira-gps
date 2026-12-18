import { describe, expect, it } from "vitest";
import {
  canEnableCamera,
  cameraAnalysisConfigSchema,
  cameraObservationSchema,
  confidenceLevel,
  queueValues,
  toQueueObservation,
  type CameraObservation,
} from "../src";

const config = {
  countingLine: [
    [0.1, 0.5],
    [0.9, 0.5],
  ],
  inDirection: "to_brazil",
  queueLane: [
    [0.5, 0.9],
    [0.5, 0.1],
  ],
  queueLaneLengthM: 300,
};

const authorized = {
  authorizationStatus: "authorized" as const,
  authorizationRef: "E-mail do dono, 18/12/2026",
  streamUrl: "rtsp://camera.example/stream",
  analysisConfig: config,
};

const obs = (over: Partial<CameraObservation> = {}): CameraObservation =>
  cameraObservationSchema.parse({
    cameraId: "7b1d9a3e-2f4c-4c7e-9a0b-1c2d3e4f5a6b",
    windowStart: "2026-12-18T14:00:00-03:00",
    windowEnd: "2026-12-18T14:05:00-03:00",
    framesAnalyzed: 300,
    vehiclesCounted: { to_brazil: 42, to_paraguay: 17 },
    vehiclesByClass: { car: 40, motorcycle: 15, bus: 2, truck: 2 },
    stoppedVehicles: 12,
    queueLengthM: 180,
    queueOccupancy: 0.6,
    confidence: 0.72,
    detector: "yolo",
    frozen: false,
    quality: "estimated",
    ...over,
  });

describe("canEnableCamera", () => {
  it("aceita fonte autorizada com referência, stream e configuração válida", () => {
    expect(canEnableCamera(authorized)).toEqual({ ok: true, reasons: [] });
  });

  it.each(["pending_authorization", "denied", "revoked"] as const)("recusa fonte com status %s", (status) => {
    const r = canEnableCamera({ ...authorized, authorizationStatus: status });
    expect(r.ok).toBe(false);
    expect(r.reasons.join(" ")).toMatch(/autorização/);
  });

  it("lista todos os motivos que faltam", () => {
    const r = canEnableCamera({ authorizationStatus: "pending_authorization", authorizationRef: " ", streamUrl: null, analysisConfig: null });
    expect(r.ok).toBe(false);
    expect(r.reasons).toHaveLength(4);
  });

  it("recusa configuração de análise inválida", () => {
    const bad = { ...config, countingLine: [[0.1, 0.5], [1.5, 0.5]] };
    expect(canEnableCamera({ ...authorized, analysisConfig: bad }).ok).toBe(false);
    expect(cameraAnalysisConfigSchema.safeParse({ ...config, countingLine: [[0.2, 0.2], [0.2, 0.2]] }).success).toBe(false);
  });
});

describe("cameraObservationSchema", () => {
  it("rejeita janela invertida e confiança fora de 0..1", () => {
    expect(() => obs({ windowEnd: "2026-12-18T13:00:00-03:00" })).toThrow();
    expect(() => obs({ confidence: 1.2 })).toThrow();
  });

  it("aplica zero às classes ausentes", () => {
    const o = cameraObservationSchema.parse({ ...obs(), vehiclesByClass: { car: 3 } });
    expect(o.vehiclesByClass).toEqual({ car: 3, motorcycle: 0, bus: 0, truck: 0 });
  });
});

describe("toQueueObservation", () => {
  const camera = { slug: "cam-teste", accessId: "acc-1" };

  it("deriva fila estimada com fonte e confiança", () => {
    const q = toQueueObservation(obs(), camera)!;
    expect(q).toMatchObject({
      accessId: "acc-1",
      lengthM: 180,
      quality: "estimated",
      source: "camera:cam-teste",
      confidence: 0.72,
      observedAt: "2026-12-18T14:05:00-03:00",
    });
  });

  it("não deriva sem acesso, sem comprimento, congelada, simulada ou com baixa confiança", () => {
    expect(toQueueObservation(obs(), { ...camera, accessId: null })).toBeNull();
    expect(toQueueObservation(obs({ queueLengthM: null }), camera)).toBeNull();
    expect(toQueueObservation(obs({ frozen: true }), camera)).toBeNull();
    expect(toQueueObservation(obs({ quality: "simulated" }), camera)).toBeNull();
    expect(toQueueObservation(obs({ confidence: 0.49 }), camera)).toBeNull();
  });
});

describe("confiança numérica na fila", () => {
  it("converte para nível exibido", () => {
    expect(confidenceLevel(0.9)).toBe("high");
    expect(confidenceLevel(0.6)).toBe("medium");
    expect(confidenceLevel(0.2)).toBe("low");
  });

  it("queueValues usa a confiança da fonte quando existe", () => {
    const now = new Date("2026-12-18T17:06:00Z");
    const base = {
      accessId: "a",
      queueEnd: null,
      queueEndBearing: null,
      lengthM: 200,
      waitMinutes: null,
      crossingMinutes: null,
      quality: "estimated" as const,
      source: "camera:x",
      observedAt: "2026-12-18T17:05:00Z",
    };
    expect(queueValues({ ...base, confidence: 0.85 }, now).lengthM.confidence).toBe("high");
    expect(queueValues({ ...base, confidence: 0.3 }, now).lengthM.confidence).toBe("low");
    expect(queueValues(base, now).lengthM.confidence).toBe("medium");
    expect(queueValues({ ...base, quality: "simulated", confidence: 0.95 }, now).lengthM.confidence).toBe("low");
  });
});
