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

import { signElevenLabs, verifyElevenLabsSignature } from "./security";

describe("verifyElevenLabsSignature", () => {
  const secret = "wsec_prueba";
  const body = JSON.stringify({ type: "post_call_transcription", data: { conversation_id: "c1" } });
  const now = 1_800_000_000_000;
  const t = String(now / 1000);

  it("acepta una firma válida", async () => {
    const header = `t=${t},${await signElevenLabs(body, t, secret)}`;
    expect(await verifyElevenLabsSignature(body, header, secret, { nowMs: now })).toEqual({ ok: true });
  });
  it("rechaza si cambia un solo byte del cuerpo", async () => {
    const header = `t=${t},${await signElevenLabs(body, t, secret)}`;
    expect(await verifyElevenLabsSignature(body.replace("c1", "c2"), header, secret, { nowMs: now })).toEqual({ ok: false, reason: "mismatch" });
  });
  it("rechaza otro secreto", async () => {
    const header = `t=${t},${await signElevenLabs(body, t, "otro")}`;
    expect((await verifyElevenLabsSignature(body, header, secret, { nowMs: now })).ok).toBe(false);
  });
  it("rechaza timestamps viejos (> 30 min) y del futuro", async () => {
    const old = String(now / 1000 - 31 * 60);
    expect(await verifyElevenLabsSignature(body, `t=${old},${await signElevenLabs(body, old, secret)}`, secret, { nowMs: now })).toEqual({ ok: false, reason: "stale" });
    const future = String(now / 1000 + 10 * 60);
    expect(await verifyElevenLabsSignature(body, `t=${future},${await signElevenLabs(body, future, secret)}`, secret, { nowMs: now })).toEqual({ ok: false, reason: "stale" });
  });
  it("rechaza headers ausentes o mal formados", async () => {
    expect(await verifyElevenLabsSignature(body, null, secret)).toEqual({ ok: false, reason: "missing" });
    expect(await verifyElevenLabsSignature(body, "v0=abc", secret)).toEqual({ ok: false, reason: "malformed" });
    expect(await verifyElevenLabsSignature(body, `t=${t},v1=abc`, secret)).toEqual({ ok: false, reason: "malformed" });
  });
});

import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";

describe("compatibilidad con el SDK oficial", () => {
  it("una firma generada aquí la acepta constructEvent del SDK", async () => {
    const secret = "wsec_sdk";
    const body = JSON.stringify({ type: "post_call_transcription", event_timestamp: 1, data: {} });
    const t = String(Math.floor(Date.now() / 1000));
    const header = `t=${t},${await signElevenLabs(body, t, secret)}`;
    const sdk = new ElevenLabsClient({ apiKey: "sin-uso" });
    await expect(sdk.webhooks.constructEvent(body, header, secret)).resolves.toMatchObject({ type: "post_call_transcription" });
    await expect(sdk.webhooks.constructEvent(body, header, "otro")).rejects.toThrow();
    expect(await verifyElevenLabsSignature(body, header, secret)).toEqual({ ok: true });
  });
});
