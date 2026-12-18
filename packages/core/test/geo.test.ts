import { describe, expect, it } from "vitest";
import {
  angleDiffDeg,
  bearingDeg,
  checkOperationCoordinate,
  distanceM,
  isValidLngLat,
  projectOnLine,
  signedTurnDeg,
} from "../src";

describe("geo", () => {
  it("valida coordenadas", () => {
    expect(isValidLngLat([-54.6, -25.5])).toBe(true);
    expect(isValidLngLat([-254.6, -25.5])).toBe(false);
    expect(isValidLngLat([Number.NaN, 1])).toBe(false);
    expect(isValidLngLat("x")).toBe(false);
    expect(isValidLngLat([1, 2, 3])).toBe(false);
  });

  it("limita à área de operação", () => {
    expect(checkOperationCoordinate([-54.6, -25.51])).toEqual({ ok: true });
    expect(checkOperationCoordinate([-46.63, -23.55])).toEqual({ ok: false, reason: "outside_operation_area" });
    expect(checkOperationCoordinate([500, 0])).toEqual({ ok: false, reason: "invalid_coordinate" });
  });

  it("distância e rumo", () => {
    const d = distanceM([-54.6, -25.5], [-54.6, -25.509]);
    expect(d).toBeGreaterThan(990);
    expect(d).toBeLessThan(1010);
    expect(bearingDeg([0, 0], [0, 1])).toBeCloseTo(0, 5);
    expect(bearingDeg([0, 0], [1, 0])).toBeCloseTo(90, 5);
    expect(angleDiffDeg(350, 10)).toBeCloseTo(20);
    expect(signedTurnDeg(0, 90)).toBeCloseTo(90);
    expect(signedTurnDeg(0, 270)).toBeCloseTo(-90);
  });

  it("projeta ponto em polilinha", () => {
    const p = projectOnLine([-54.6005, -25.5001], [
      [-54.601, -25.5],
      [-54.6, -25.5],
    ])!;
    expect(p.distanceM).toBeLessThan(15);
    expect(p.segmentIndex).toBe(0);
    expect(Math.round(p.bearing)).toBe(90);
  });
});
