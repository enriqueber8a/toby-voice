import { describe, expect, it } from "vitest";
import { monthStartUtc, serviceMode } from "./usage";

describe("uso", () => {
  it("inicio de mes en la zona del negocio", () => {
    expect(monthStartUtc("America/Tijuana", new Date("2026-12-15T12:00:00Z")).toISOString()).toBe("2026-12-01T08:00:00.000Z");
    // 1 de dic a las 03:00 UTC sigue siendo 30 de nov en Tijuana
    expect(monthStartUtc("America/Tijuana", new Date("2026-12-01T03:00:00Z")).toISOString()).toBe("2026-11-01T07:00:00.000Z");
  });
  it("modo solo recados al llegar al límite", () => {
    expect(serviceMode({ ratio: 0.99, limit: 300 })).toBe("normal");
    expect(serviceMode({ ratio: 1, limit: 300 })).toBe("solo_recados");
    expect(serviceMode({ ratio: 5, limit: 0 })).toBe("normal"); // 0 = sin límite
  });
});
