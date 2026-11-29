import { createHash, timingSafeEqual } from "node:crypto";

/** Comparación en tiempo constante (vía hash para no filtrar la longitud). */
export function safeEqual(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

/** Verifica `Authorization: Bearer <secret>`. */
export function verifyBearer(header: string | null, secret: string | undefined): boolean {
  if (!secret || !header) return false;
  const m = /^Bearer\s+(.+)$/i.exec(header.trim());
  return !!m?.[1] && safeEqual(m[1], secret);
}

/**
 * Rate limit en memoria (ventana fija). Suficiente para frenar abuso desde una
 * instancia; en Vercel cada instancia tiene su propio contador (ver DECISIONES.md).
 */
const buckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(key: string, limit: number, windowMs: number, now = Date.now()): { ok: boolean; retryAfterS: number } {
  const b = buckets.get(key);
  if (!b || now >= b.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    if (buckets.size > 10_000) {
      for (const [k, v] of buckets) if (now >= v.resetAt) buckets.delete(k);
    }
    return { ok: true, retryAfterS: 0 };
  }
  b.count++;
  return b.count <= limit ? { ok: true, retryAfterS: 0 } : { ok: false, retryAfterS: Math.ceil((b.resetAt - now) / 1000) };
}

export function resetRateLimits() {
  buckets.clear();
}

export function clientIp(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip") || "desconocida";
}

/**
 * Verifica el header `ElevenLabs-Signature` de los webhooks post-llamada.
 *
 * Formato `t=<unix>,v0=<hex>` con v0 = HMAC-SHA256(secret, `${t}.${rawBody}`).
 * Tomado de la implementación oficial del SDK (@elevenlabs/elevenlabs-js,
 * wrapper/webhooks.js → constructEvent), que es el método que documenta
 * https://elevenlabs.io/docs/eleven-agents/workflows/post-call-webhooks.
 * Diferencias con el SDK: comparación en tiempo constante y también se rechazan
 * timestamps del futuro (> 5 min).
 */
export type SignatureCheck = { ok: true } | { ok: false; reason: "missing" | "malformed" | "stale" | "mismatch" };

export async function verifyElevenLabsSignature(
  rawBody: string,
  header: string | null,
  secret: string | undefined,
  { nowMs = Date.now(), toleranceS = 30 * 60 } = {},
): Promise<SignatureCheck> {
  if (!header || !secret) return { ok: false, reason: "missing" };
  const parts = header.split(",").map((p) => p.trim());
  const t = parts.find((p) => p.startsWith("t="))?.slice(2);
  const v0 = parts.find((p) => p.startsWith("v0="));
  if (!t || !v0 || !/^\d+$/.test(t)) return { ok: false, reason: "malformed" };
  const ts = Number(t) * 1000;
  if (ts < nowMs - toleranceS * 1000 || ts > nowMs + 5 * 60 * 1000) return { ok: false, reason: "stale" };
  const expected = await signElevenLabs(rawBody, t, secret);
  return safeEqual(v0, expected) ? { ok: true } : { ok: false, reason: "mismatch" };
}

/** Firma un cuerpo igual que ElevenLabs (para pruebas). */
export async function signElevenLabs(rawBody: string, timestamp: string, secret: string): Promise<string> {
  const { createHmac } = await import("node:crypto");
  return `v0=${createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex")}`;
}
