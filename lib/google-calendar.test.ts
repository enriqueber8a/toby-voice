import { describe, expect, it } from "vitest";
import { signState, verifyState } from "./google-calendar";

describe("state de OAuth", () => {
  const id = "10000000-0000-4000-a000-000000000001";
  it("verifica un state firmado y vigente", () => {
    expect(verifyState(signState(id))).toBe(id);
  });
  it("rechaza state alterado, de otro negocio o vencido", () => {
    const s = signState(id);
    expect(verifyState(s.replace(id, "10000000-0000-4000-a000-000000000002"))).toBeNull();
    expect(verifyState(`${s}x`)).toBeNull();
    expect(verifyState(signState(id, Date.now() - 11 * 60_000))).toBeNull();
    expect(verifyState("basura")).toBeNull();
  });
});
