import { beforeEach, describe, expect, it } from "vitest";
import { rateLimit, resetRateLimits, safeEqual, verifyBearer } from "./security";

describe("verifyBearer", () => {
  it("acepta el secreto correcto y rechaza el resto", () => {
    expect(verifyBearer("Bearer abc123", "abc123")).toBe(true);
    expect(verifyBearer("bearer abc123", "abc123")).toBe(true);
    expect(verifyBearer("Bearer abc124", "abc123")).toBe(false);
    expect(verifyBearer("abc123", "abc123")).toBe(false);
    expect(verifyBearer(null, "abc123")).toBe(false);
    expect(verifyBearer("Bearer abc123", undefined)).toBe(false);
  });
  it("safeEqual distingue longitudes", () => expect(safeEqual("a", "aa")).toBe(false));
});

describe("rateLimit", () => {
  beforeEach(resetRateLimits);
  it("deja pasar hasta el límite y luego bloquea", () => {
    const now = 1_000_000;
    for (let i = 0; i < 3; i++) expect(rateLimit("k", 3, 60_000, now).ok).toBe(true);
    const blocked = rateLimit("k", 3, 60_000, now + 1000);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterS).toBe(59);
    expect(rateLimit("k", 3, 60_000, now + 60_000).ok).toBe(true);
  });
  it("las llaves son independientes", () => {
    expect(rateLimit("a", 1, 1000, 0).ok).toBe(true);
    expect(rateLimit("b", 1, 1000, 0).ok).toBe(true);
    expect(rateLimit("a", 1, 1000, 1).ok).toBe(false);
  });
});
