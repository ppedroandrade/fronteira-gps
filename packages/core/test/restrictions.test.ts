import { describe, expect, it } from "vitest";
import { isRestrictionInEffect, localClock, restrictionInputSchema, type Restriction } from "../src";

const base: Pick<
  Restriction,
  "status" | "validFrom" | "validUntil" | "daysOfWeek" | "startTime" | "endTime" | "timezone"
> = {
  status: "active",
  validFrom: null,
  validUntil: null,
  daysOfWeek: [],
  startTime: null,
  endTime: null,
  timezone: "America/Asuncion",
};

// 2026-12-18 é sexta-feira. Asunción = UTC-3.
const at = (localIso: string) => new Date(`${localIso}-03:00`);

describe("vigência de restrições", () => {
  it("usa o relógio local do fuso", () => {
    expect(localClock(at("2026-12-18T07:30:00"), "America/Asuncion")).toEqual({ day: 5, minutes: 450 });
  });

  it("inativa ou pendente nunca vale", () => {
    expect(isRestrictionInEffect({ ...base, status: "inactive" }, at("2026-12-18T10:00:00"))).toBe(false);
    expect(isRestrictionInEffect({ ...base, status: "pending_review" }, at("2026-12-18T10:00:00"))).toBe(false);
  });

  it("sem janela = sempre", () => {
    expect(isRestrictionInEffect(base, at("2026-12-18T03:00:00"))).toBe(true);
  });

  it("janela horária simples, fim exclusivo", () => {
    const r = { ...base, startTime: "07:00", endTime: "09:00" };
    expect(isRestrictionInEffect(r, at("2026-12-18T06:59:00"))).toBe(false);
    expect(isRestrictionInEffect(r, at("2026-12-18T07:00:00"))).toBe(true);
    expect(isRestrictionInEffect(r, at("2026-12-18T08:59:00"))).toBe(true);
    expect(isRestrictionInEffect(r, at("2026-12-18T09:00:00"))).toBe(false);
  });

  it("dias da semana", () => {
    const r = { ...base, daysOfWeek: [1, 2, 3, 4] as Restriction["daysOfWeek"] };
    expect(isRestrictionInEffect(r, at("2026-12-18T10:00:00"))).toBe(false); // sexta
    expect(isRestrictionInEffect(r, at("2026-12-17T10:00:00"))).toBe(true); // quinta
  });

  it("janela que cruza a meia-noite pertence ao dia de início", () => {
    const r = { ...base, daysOfWeek: [5] as Restriction["daysOfWeek"], startTime: "22:00", endTime: "06:00" };
    expect(isRestrictionInEffect(r, at("2026-12-18T23:00:00"))).toBe(true); // sexta 23h
    expect(isRestrictionInEffect(r, at("2026-12-19T05:00:00"))).toBe(true); // sábado 5h (começou sexta)
    expect(isRestrictionInEffect(r, at("2026-12-19T06:00:00"))).toBe(false);
    expect(isRestrictionInEffect(r, at("2026-12-18T05:00:00"))).toBe(false); // sexta 5h (começou quinta)
  });

  it("período de validade", () => {
    const r = { ...base, validFrom: "2026-12-18T00:00:00-03:00", validUntil: "2026-12-19T00:00:00-03:00" };
    expect(isRestrictionInEffect(r, at("2026-12-17T23:59:00"))).toBe(false);
    expect(isRestrictionInEffect(r, at("2026-12-18T12:00:00"))).toBe(true);
    expect(isRestrictionInEffect(r, at("2026-12-19T00:00:00"))).toBe(false);
  });
});

describe("validação de entrada", () => {
  const valid = {
    title: "Bloqueio por cones",
    type: "closure",
    geometry: [
      [-54.611, -25.51],
      [-54.609, -25.51],
    ],
    sourceType: "field_verification",
  };

  it("aceita entrada válida com padrões seguros", () => {
    const r = restrictionInputSchema.parse(valid);
    expect(r.status).toBe("pending_review");
    expect(r.direction).toBe("both");
    expect(r.timezone).toBe("America/Asuncion");
  });

  it("rejeita coordenadas fora da área", () => {
    expect(restrictionInputSchema.safeParse({ ...valid, geometry: [[-46.6, -23.5], [-46.61, -23.5]] }).success).toBe(false);
  });

  it("exige horários em par e diferentes", () => {
    expect(restrictionInputSchema.safeParse({ ...valid, startTime: "07:00" }).success).toBe(false);
    expect(restrictionInputSchema.safeParse({ ...valid, startTime: "07:00", endTime: "07:00" }).success).toBe(false);
    expect(restrictionInputSchema.safeParse({ ...valid, startTime: "7:00", endTime: "09:00" }).success).toBe(false);
  });

  it("conversão proibida exige 3 pontos", () => {
    expect(restrictionInputSchema.safeParse({ ...valid, type: "turn_ban" }).success).toBe(false);
  });

  it("sentido único exige direction=forward", () => {
    expect(restrictionInputSchema.safeParse({ ...valid, type: "one_way", direction: "both" }).success).toBe(false);
    expect(restrictionInputSchema.safeParse({ ...valid, type: "one_way", direction: "forward" }).success).toBe(true);
  });

  it("validade invertida é rejeitada", () => {
    expect(
      restrictionInputSchema.safeParse({
        ...valid,
        validFrom: "2026-12-19T00:00:00-03:00",
        validUntil: "2026-12-18T00:00:00-03:00",
      }).success,
    ).toBe(false);
  });

  it("fuso inválido é rejeitado", () => {
    expect(restrictionInputSchema.safeParse({ ...valid, timezone: "Marte/Base" }).success).toBe(false);
  });
});
