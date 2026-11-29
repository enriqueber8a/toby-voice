import "server-only";
import { createHmac } from "node:crypto";
import type { BusyInterval } from "@/lib/availability";
import type { Db } from "@/lib/business-data";
import { getServerEnv, requireServerEnv } from "@/lib/env.server";
import { safeEqual } from "@/lib/security";

/**
 * Google Calendar por estilista (Fase 6), con la REST de Google vía fetch
 * (sin `googleapis`, ver DECISIONES.md).
 *   OAuth 2.0 web server flow: https://developers.google.com/identity/protocols/oauth2/web-server
 *   Events: https://developers.google.com/workspace/calendar/api/v3/reference/events
 *   FreeBusy: https://developers.google.com/workspace/calendar/api/v3/reference/freebusy/query
 *
 * La agenda interna es la fuente de verdad: las citas se copian al calendario
 * del estilista y los eventos que él tenga en Google bloquean horarios.
 */

const SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/calendar.freebusy",
  "https://www.googleapis.com/auth/calendar.readonly",
];

function stateSecret() {
  const env = getServerEnv();
  const s = env.OAUTH_STATE_SECRET ?? env.CRON_SECRET ?? env.AGENT_TOOL_SECRET;
  if (!s) throw new Error("Falta OAUTH_STATE_SECRET para firmar el state de OAuth.");
  return s;
}

/** state = businessId.expira.firma (HMAC) para evitar CSRF y amarrar el negocio. */
export function signState(businessId: string, now = Date.now()): string {
  const exp = Math.floor(now / 1000) + 10 * 60;
  const payload = `${businessId}.${exp}`;
  return `${payload}.${createHmac("sha256", stateSecret()).update(payload).digest("base64url")}`;
}

export function verifyState(state: string, now = Date.now()): string | null {
  const [businessId, exp, sig] = state.split(".");
  if (!businessId || !exp || !sig) return null;
  const expected = createHmac("sha256", stateSecret()).update(`${businessId}.${exp}`).digest("base64url");
  if (!safeEqual(sig, expected) || Number(exp) * 1000 < now) return null;
  return businessId;
}

function redirectUri() {
  return `${getServerEnv().APP_BASE_URL.replace(/\/$/, "")}/api/google/callback`;
}

export function authUrl(businessId: string): string {
  const { GOOGLE_CLIENT_ID } = requireServerEnv("GOOGLE_CLIENT_ID");
  const p = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state: signState(businessId),
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${p.toString()}`;
}

type TokenResponse = { access_token: string; expires_in: number; refresh_token?: string; id_token?: string };

async function tokenRequest(body: Record<string, string>): Promise<TokenResponse> {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = requireServerEnv("GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: GOOGLE_CLIENT_ID, client_secret: GOOGLE_CLIENT_SECRET, ...body }),
  });
  if (!res.ok) throw new Error(`Google token ${res.status}: ${await res.text()}`);
  return (await res.json()) as TokenResponse;
}

/** Intercambia el code del callback y guarda el refresh token del negocio. */
export async function connectWithCode(db: Db, businessId: string, code: string) {
  const t = await tokenRequest({ code, grant_type: "authorization_code", redirect_uri: redirectUri() });
  if (!t.refresh_token) throw new Error("Google no devolvió refresh_token (revoca el acceso y vuelve a conectar).");
  // id_token llega directo de Google por TLS: basta decodificarlo para leer el correo.
  const email = t.id_token ? (JSON.parse(Buffer.from(t.id_token.split(".")[1] ?? "", "base64url").toString()) as { email?: string }).email : null;
  const { error } = await db
    .from("google_connections")
    .upsert({ business_id: businessId, refresh_token: t.refresh_token, google_email: email ?? null }, { onConflict: "business_id" });
  if (error) throw new Error(`No se pudo guardar la conexión: ${error.message}`);
  return { email };
}

const tokenCache = new Map<string, { token: string; exp: number }>();

async function accessToken(db: Db, businessId: string): Promise<string | null> {
  const hit = tokenCache.get(businessId);
  if (hit && hit.exp > Date.now() + 60_000) return hit.token;
  const { data } = await db.from("google_connections").select("refresh_token").eq("business_id", businessId).maybeSingle();
  if (!data) return null;
  const t = await tokenRequest({ refresh_token: data.refresh_token, grant_type: "refresh_token" });
  tokenCache.set(businessId, { token: t.access_token, exp: Date.now() + t.expires_in * 1000 });
  return t.access_token;
}

function configured() {
  const env = getServerEnv();
  return !!env.GOOGLE_CLIENT_ID && !!env.GOOGLE_CLIENT_SECRET;
}

/**
 * Horarios ocupados en Google de los estilistas con calendario. Se usa en la
 * disponibilidad con un tiempo límite corto: si Google tarda o falla, se
 * ignora (la agenda interna sigue mandando) para no frenar la llamada.
 */
export async function googleBusy(
  db: Db,
  businessId: string,
  staff: { id: string; googleCalendarId: string | null }[],
  from: Date,
  to: Date,
  timeoutMs = 700,
): Promise<BusyInterval[]> {
  const withCal = staff.filter((s) => s.googleCalendarId);
  if (!configured() || withCal.length === 0) return [];
  try {
    const token = await accessToken(db, businessId);
    if (!token) return [];
    const res = await fetch("https://www.googleapis.com/calendar/v3/freeBusy", {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ timeMin: from.toISOString(), timeMax: to.toISOString(), items: withCal.map((s) => ({ id: s.googleCalendarId })) }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as { calendars?: Record<string, { busy?: { start: string; end: string }[] }> };
    return withCal.flatMap((s) =>
      (json.calendars?.[s.googleCalendarId!]?.busy ?? []).map((b) => ({ staffId: s.id, start: new Date(b.start), end: new Date(b.end) })),
    );
  } catch {
    return [];
  }
}

/** Copia/actualiza/borra la cita en el calendario del estilista. */
export async function syncAppointmentToGoogle(db: Db, businessId: string, appointmentId: string) {
  if (!configured()) return "no_configurado" as const;
  const { data: a } = await db
    .from("appointments")
    .select("id, starts_at, ends_at, status, google_event_id, customers(name, phone_e164), services(name), staff(google_calendar_id, name), businesses(name, timezone)")
    .eq("business_id", businessId)
    .eq("id", appointmentId)
    .maybeSingle();
  const calendarId = a?.staff?.google_calendar_id;
  if (!a || !calendarId) return "sin_calendario" as const;
  const token = await accessToken(db, businessId);
  if (!token) return "sin_conexion" as const;
  const base = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`;
  const headers = { authorization: `Bearer ${token}`, "content-type": "application/json" };
  const active = a.status === "booked" || a.status === "confirmed";

  if (!active) {
    if (a.google_event_id) {
      await fetch(`${base}/${encodeURIComponent(a.google_event_id)}`, { method: "DELETE", headers });
      await db.from("appointments").update({ google_event_id: null }).eq("id", a.id);
    }
    return "borrado" as const;
  }

  const event = {
    summary: `${a.services?.name ?? "Cita"} · ${a.customers?.name ?? "Cliente"}`,
    description: `Agendada en Toby.\nTeléfono: ${a.customers?.phone_e164 ?? ""}`,
    start: { dateTime: a.starts_at, timeZone: a.businesses?.timezone },
    end: { dateTime: a.ends_at, timeZone: a.businesses?.timezone },
    extendedProperties: { private: { toby_appointment_id: a.id } },
  };
  const res = a.google_event_id
    ? await fetch(`${base}/${encodeURIComponent(a.google_event_id)}`, { method: "PATCH", headers, body: JSON.stringify(event) })
    : await fetch(base, { method: "POST", headers, body: JSON.stringify(event) });
  if (!res.ok) throw new Error(`Google Calendar ${res.status}: ${await res.text()}`);
  const json = (await res.json()) as { id: string };
  if (json.id !== a.google_event_id) await db.from("appointments").update({ google_event_id: json.id }).eq("id", a.id);
  return "sincronizado" as const;
}

/** Calendarios del usuario conectado (para elegir el de cada estilista). */
export async function listCalendars(db: Db, businessId: string): Promise<{ id: string; name: string }[]> {
  if (!configured()) return [];
  try {
    const token = await accessToken(db, businessId);
    if (!token) return [];
    const res = await fetch("https://www.googleapis.com/calendar/v3/users/me/calendarList?minAccessRole=writer", {
      headers: { authorization: `Bearer ${token}` },
    });
    if (!res.ok) return [];
    const json = (await res.json()) as { items?: { id: string; summary: string }[] };
    return (json.items ?? []).map((c) => ({ id: c.id, name: c.summary }));
  } catch {
    return [];
  }
}
