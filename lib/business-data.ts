import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { HoursRow, StaffInput } from "@/lib/availability";
import type { Database, Tables } from "@/types/database";

export type Db = SupabaseClient<Database>;

export type BusinessRow = Tables<"businesses">;
export type ServiceRow = Tables<"services">;

export type BusinessContext = {
  business: BusinessRow;
  hours: HoursRow[];
  closures: string[];
  services: ServiceRow[];
  staff: (StaffInput & { googleCalendarId: string | null })[];
  faq: { question: string; answer: string }[];
};

type CacheEntry = { at: number; value: BusinessContext };
const cache = new Map<string, CacheEntry>();
const TTL_MS = 30_000;

/** Invalida el caché del negocio (al editar configuración desde el panel). */
export function invalidateBusinessCache(businessId: string) {
  cache.delete(businessId);
}

function check<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`Error al leer ${what}: ${res.error.message}`);
  if (res.data === null) throw new Error(`No se encontró ${what}`);
  return res.data;
}

/**
 * Carga todo lo que el motor de disponibilidad y las tools necesitan de un
 * negocio, en paralelo, con caché de 30 s (el webhook de inicio debe
 * responder en < 500 ms). `db` debe ser el cliente admin (service role).
 */
export async function loadBusinessContext(db: Db, businessId: string, { fresh = false } = {}): Promise<BusinessContext> {
  const hit = cache.get(businessId);
  if (!fresh && hit && Date.now() - hit.at < TTL_MS) return hit.value;

  const [business, hours, closures, services, staff, staffHours, staffServices, faq] = await Promise.all([
    db.from("businesses").select("*").eq("id", businessId).single(),
    db.from("business_hours").select("weekday, opens, closes, closed").eq("business_id", businessId),
    db.from("business_closures").select("date").eq("business_id", businessId),
    db.from("services").select("*").eq("business_id", businessId).eq("active", true).order("name"),
    db.from("staff").select("id, name, active, google_calendar_id").eq("business_id", businessId).order("name"),
    db.from("staff_hours").select("staff_id, weekday, opens, closes").eq("business_id", businessId),
    db.from("staff_services").select("staff_id, service_id").eq("business_id", businessId),
    db.from("faq").select("question, answer").eq("business_id", businessId),
  ]);

  const staffHoursRows = check(staffHours, "horarios del equipo");
  const staffServiceRows = check(staffServices, "servicios del equipo");

  const value: BusinessContext = {
    business: check(business, "el negocio"),
    hours: check(hours, "horarios"),
    closures: check(closures, "cierres").map((c) => c.date),
    services: check(services, "servicios"),
    staff: check(staff, "equipo").map((s) => ({
      id: s.id,
      name: s.name,
      active: s.active,
      googleCalendarId: s.google_calendar_id,
      hours: staffHoursRows.filter((h) => h.staff_id === s.id),
      serviceIds: staffServiceRows.filter((x) => x.staff_id === s.id).map((x) => x.service_id),
    })),
    faq: check(faq, "preguntas frecuentes"),
  };
  cache.set(businessId, { at: Date.now(), value });
  return value;
}

/** Resuelve el negocio por el número al que llamaron (Twilio) o por agent_id. */
export async function resolveBusinessId(
  db: Db,
  by: { calledNumber?: string | null; agentId?: string | null },
): Promise<string | null> {
  if (by.calledNumber) {
    const { data } = await db.from("businesses").select("id").eq("phone_e164", by.calledNumber).maybeSingle();
    if (data) return data.id;
  }
  if (by.agentId) {
    const { data } = await db.from("businesses").select("id").eq("elevenlabs_agent_id", by.agentId).maybeSingle();
    if (data) return data.id;
  }
  return null;
}
