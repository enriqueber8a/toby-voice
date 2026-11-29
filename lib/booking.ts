import "server-only";
import {
  findAvailability,
  isSlotAvailable,
  type AvailabilityInput,
  type BusyInterval,
  type PartOfDay,
  type Slot,
} from "@/lib/availability";
import { loadBusinessContext, type BusinessContext, type Db, type ServiceRow } from "@/lib/business-data";
import { googleBusy } from "@/lib/google-calendar";
import { normalizePhone } from "@/lib/phone";
import { matchService, matchStaff } from "@/lib/service-match";
import { addDays, addMinutes, toLocalDate, zonedToUtc } from "@/lib/time";

/**
 * Capa de reservas sobre Supabase (cliente admin, siempre filtrando por
 * business_id). La atomicidad la garantiza la restricción de exclusión
 * `appointments_no_overlap`: si dos llamadas reservan el mismo hueco a la vez,
 * la segunda recibe 23P01 y se le devuelven alternativas.
 */

const ACTIVE = ["booked", "confirmed"] as const;
const EXCLUSION_VIOLATION = "23P01";

export async function loadBusy(db: Db, businessId: string, from: Date, to: Date, ignoreId?: string): Promise<BusyInterval[]> {
  let q = db
    .from("appointments")
    .select("id, staff_id, starts_at, blocked_until")
    .eq("business_id", businessId)
    .in("status", [...ACTIVE])
    .lt("starts_at", to.toISOString())
    .gt("blocked_until", from.toISOString());
  if (ignoreId) q = q.neq("id", ignoreId);
  const { data, error } = await q;
  if (error) throw new Error(`Error al leer citas: ${error.message}`);
  return data.map((a) => ({ staffId: a.staff_id, start: new Date(a.starts_at), end: new Date(a.blocked_until) }));
}

/** Citas internas + eventos del Google Calendar de cada estilista (si está conectado). */
async function loadAllBusy(db: Db, ctx: BusinessContext, from: Date, to: Date, ignoreId?: string): Promise<BusyInterval[]> {
  const [own, google] = await Promise.all([loadBusy(db, ctx.business.id, from, to, ignoreId), googleBusy(db, ctx.business.id, ctx.staff, from, to)]);
  return google.length ? [...own, ...google] : own;
}

function baseInput(ctx: BusinessContext, service: ServiceRow, now: Date): Omit<AvailabilityInput, "dateFrom" | "busy"> {
  return {
    timezone: ctx.business.timezone,
    now,
    service: { id: service.id, durationMin: service.duration_min, bufferMin: service.buffer_min },
    staff: ctx.staff,
    businessHours: ctx.hours,
    closures: ctx.closures,
    minNoticeMin: ctx.business.min_notice_min,
    horizonDays: ctx.business.booking_horizon_days,
  };
}

/** Rango UTC que cubre las fechas locales [from, to] (+1 día por horarios que cruzan medianoche). */
function utcRange(tz: string, from: string, to: string): [Date, Date] {
  return [zonedToUtc(from, 0, tz), zonedToUtc(addDays(to, 2), 0, tz)];
}

export type AvailabilityQuery = {
  service: string;
  dateFrom: string;
  dateTo?: string;
  staffName?: string;
  partOfDay?: PartOfDay;
  now?: Date;
};

export type AvailabilityResult =
  | { kind: "ok"; service: ServiceRow; slots: Slot[]; staffName?: string }
  | { kind: "service_not_found" }
  | { kind: "service_ambiguous"; options: ServiceRow[] }
  | { kind: "staff_not_found"; staffNames: string[] }
  | { kind: "staff_cannot_do_service"; service: ServiceRow; staffName: string };

export async function checkAvailability(db: Db, businessId: string, q: AvailabilityQuery): Promise<AvailabilityResult> {
  const ctx = await loadBusinessContext(db, businessId);
  const now = q.now ?? new Date();

  const match = matchService(q.service, ctx.services);
  if (match.kind === "none") return { kind: "service_not_found" };
  if (match.kind === "ambiguous") return { kind: "service_ambiguous", options: match.candidates };
  const service = match.service;

  let staffId: string | undefined;
  let staffName: string | undefined;
  if (q.staffName) {
    const active = ctx.staff.filter((s) => s.active);
    const staff = matchStaff(q.staffName, active);
    if (!staff) return { kind: "staff_not_found", staffNames: active.map((s) => s.name) };
    if (!staff.serviceIds.includes(service.id)) {
      return { kind: "staff_cannot_do_service", service, staffName: staff.name };
    }
    staffId = staff.id;
    staffName = staff.name;
  }

  const tz = ctx.business.timezone;
  const today = toLocalDate(now, tz);
  const from = q.dateFrom < today ? today : q.dateFrom;
  // Sin rango: busca hasta 7 días hacia adelante para tener alternativas.
  const to = q.dateTo && q.dateTo >= from ? q.dateTo : addDays(from, q.dateTo ? 0 : 6);
  const [rangeFrom, rangeTo] = utcRange(tz, from, to);
  const busy = await loadAllBusy(db, ctx, rangeFrom, rangeTo);

  let slots = findAvailability({ ...baseInput(ctx, service, now), dateFrom: from, dateTo: from, busy, staffId, partOfDay: q.partOfDay });
  if (slots.length === 0 && to > from) {
    slots = findAvailability({ ...baseInput(ctx, service, now), dateFrom: addDays(from, 1), dateTo: to, busy, staffId, partOfDay: q.partOfDay });
  }
  return { kind: "ok", service, slots, staffName };
}

/** Alternativas cercanas a un horario (mismo día y siguientes). */
export async function alternativesNear(
  db: Db,
  businessId: string,
  service: ServiceRow,
  start: Date,
  staffId?: string,
  now = new Date(),
): Promise<Slot[]> {
  const ctx = await loadBusinessContext(db, businessId);
  const tz = ctx.business.timezone;
  const day = toLocalDate(start, tz);
  const to = addDays(day, 6);
  const busy = await loadAllBusy(db, ctx, ...utcRange(tz, day, to));
  const input = { ...baseInput(ctx, service, now), dateFrom: day, dateTo: to, busy, maxSlots: 3 };
  const withStaff = staffId ? findAvailability({ ...input, staffId }) : [];
  if (withStaff.length >= 3) return withStaff;
  const any = findAvailability(input);
  const seen = new Set(withStaff.map((s) => s.start.getTime()));
  return [...withStaff, ...any.filter((s) => !seen.has(s.start.getTime()))].slice(0, 3);
}

export type BookingInput = {
  serviceId: string;
  staffId: string;
  start: Date;
  customerName: string;
  customerPhone: string;
  source?: "ai_call" | "panel" | "whatsapp";
  conversationId?: string | null;
  now?: Date;
};

export type BookingFailure = {
  ok: false;
  reason: "slot_taken" | "invalid_service" | "invalid_staff" | "invalid_phone" | "outside_hours";
  alternatives: Slot[];
};

export type BookingResult =
  | { ok: true; appointmentId: string; customerId: string; service: ServiceRow; staffName: string; start: Date; end: Date }
  | BookingFailure;

async function upsertCustomer(db: Db, businessId: string, phone: string, name: string): Promise<string> {
  const { data: existing } = await db
    .from("customers")
    .select("id, name")
    .eq("business_id", businessId)
    .eq("phone_e164", phone)
    .maybeSingle();
  if (existing) {
    if (!existing.name && name) await db.from("customers").update({ name }).eq("id", existing.id);
    return existing.id;
  }
  const { data, error } = await db
    .from("customers")
    .upsert({ business_id: businessId, phone_e164: phone, name: name || null }, { onConflict: "business_id,phone_e164" })
    .select("id")
    .single();
  if (error) throw new Error(`No se pudo guardar el cliente: ${error.message}`);
  return data.id;
}

export async function createBooking(db: Db, businessId: string, b: BookingInput): Promise<BookingResult> {
  const ctx = await loadBusinessContext(db, businessId);
  const now = b.now ?? new Date();
  const service = ctx.services.find((s) => s.id === b.serviceId);
  if (!service) return { ok: false, reason: "invalid_service", alternatives: [] };
  const staff = ctx.staff.find((s) => s.id === b.staffId && s.active);
  if (!staff || !staff.serviceIds.includes(service.id)) {
    return { ok: false, reason: "invalid_staff", alternatives: await alternativesNear(db, businessId, service, b.start, undefined, now) };
  }
  const phone = normalizePhone(b.customerPhone);
  if (!phone) return { ok: false, reason: "invalid_phone", alternatives: [] };

  const tz = ctx.business.timezone;
  const day = toLocalDate(b.start, tz);
  const busy = await loadAllBusy(db, ctx, ...utcRange(tz, day, day));
  if (!isSlotAvailable({ ...baseInput(ctx, service, now), dateFrom: day, busy }, b.start, staff.id)) {
    const taken = busy.some((x) => x.staffId === staff.id && x.start < addMinutes(b.start, service.duration_min + service.buffer_min) && b.start < x.end);
    return {
      ok: false,
      reason: taken ? "slot_taken" : "outside_hours",
      alternatives: await alternativesNear(db, businessId, service, b.start, staff.id, now),
    };
  }

  const customerId = await upsertCustomer(db, businessId, phone, b.customerName.trim());
  const end = addMinutes(b.start, service.duration_min);
  const { data, error } = await db
    .from("appointments")
    .insert({
      business_id: businessId,
      customer_id: customerId,
      staff_id: staff.id,
      service_id: service.id,
      starts_at: b.start.toISOString(),
      ends_at: end.toISOString(),
      blocked_until: addMinutes(end, service.buffer_min).toISOString(),
      status: "booked",
      source: b.source ?? "ai_call",
      conversation_id: b.conversationId ?? null,
    })
    .select("id")
    .single();

  if (error) {
    if (error.code === EXCLUSION_VIOLATION) {
      return { ok: false, reason: "slot_taken", alternatives: await alternativesNear(db, businessId, service, b.start, staff.id, now) };
    }
    throw new Error(`No se pudo crear la cita: ${error.message}`);
  }
  return { ok: true, appointmentId: data.id, customerId, service, staffName: staff.name, start: b.start, end };
}

export type UpcomingAppointment = {
  id: string;
  start: Date;
  serviceId: string;
  serviceName: string;
  staffId: string;
  staffName: string;
};

export async function findUpcoming(db: Db, businessId: string, customerPhone: string, now = new Date()): Promise<UpcomingAppointment[]> {
  const phone = normalizePhone(customerPhone);
  if (!phone) return [];
  const { data: customer } = await db
    .from("customers")
    .select("id")
    .eq("business_id", businessId)
    .eq("phone_e164", phone)
    .maybeSingle();
  if (!customer) return [];
  const { data, error } = await db
    .from("appointments")
    .select("id, starts_at, service_id, staff_id, services(name), staff(name)")
    .eq("business_id", businessId)
    .eq("customer_id", customer.id)
    .in("status", [...ACTIVE])
    .gte("starts_at", now.toISOString())
    .order("starts_at")
    .limit(5);
  if (error) throw new Error(`Error al buscar citas: ${error.message}`);
  return data.map((a) => ({
    id: a.id,
    start: new Date(a.starts_at),
    serviceId: a.service_id,
    serviceName: a.services?.name ?? "servicio",
    staffId: a.staff_id,
    staffName: a.staff?.name ?? "",
  }));
}

async function loadAppointment(db: Db, businessId: string, id: string) {
  const { data } = await db
    .from("appointments")
    .select("id, staff_id, service_id, starts_at, status, customer_id")
    .eq("business_id", businessId)
    .eq("id", id)
    .maybeSingle();
  return data;
}

export type RescheduleResult =
  | { ok: true; start: Date; staffName: string; serviceName: string }
  | { ok: false; reason: "not_found" | "not_active" | "slot_taken" | "outside_hours" | "invalid_staff"; alternatives: Slot[] };

export async function rescheduleBooking(
  db: Db,
  businessId: string,
  r: { appointmentId: string; newStart: Date; staffId?: string; now?: Date },
): Promise<RescheduleResult> {
  const now = r.now ?? new Date();
  const appt = await loadAppointment(db, businessId, r.appointmentId);
  if (!appt) return { ok: false, reason: "not_found", alternatives: [] };
  if (!ACTIVE.includes(appt.status as (typeof ACTIVE)[number])) return { ok: false, reason: "not_active", alternatives: [] };

  const ctx = await loadBusinessContext(db, businessId);
  const service = ctx.services.find((s) => s.id === appt.service_id);
  const staff = ctx.staff.find((s) => s.id === (r.staffId ?? appt.staff_id) && s.active);
  if (!service) return { ok: false, reason: "not_found", alternatives: [] };
  if (!staff || !staff.serviceIds.includes(service.id)) {
    return { ok: false, reason: "invalid_staff", alternatives: await alternativesNear(db, businessId, service, r.newStart, undefined, now) };
  }

  const tz = ctx.business.timezone;
  const day = toLocalDate(r.newStart, tz);
  const busy = await loadAllBusy(db, ctx, ...utcRange(tz, day, day), appt.id);
  if (!isSlotAvailable({ ...baseInput(ctx, service, now), dateFrom: day, busy }, r.newStart, staff.id)) {
    return { ok: false, reason: "slot_taken", alternatives: await alternativesNear(db, businessId, service, r.newStart, staff.id, now) };
  }

  const end = addMinutes(r.newStart, service.duration_min);
  const { error } = await db
    .from("appointments")
    .update({
      staff_id: staff.id,
      starts_at: r.newStart.toISOString(),
      ends_at: end.toISOString(),
      blocked_until: addMinutes(end, service.buffer_min).toISOString(),
      status: "booked",
    })
    .eq("business_id", businessId)
    .eq("id", appt.id);
  if (error) {
    if (error.code === EXCLUSION_VIOLATION) {
      return { ok: false, reason: "slot_taken", alternatives: await alternativesNear(db, businessId, service, r.newStart, staff.id, now) };
    }
    throw new Error(`No se pudo reprogramar: ${error.message}`);
  }
  return { ok: true, start: r.newStart, staffName: staff.name, serviceName: service.name };
}

export async function cancelBooking(
  db: Db,
  businessId: string,
  c: { appointmentId: string; reason?: string },
): Promise<{ ok: true; start: Date } | { ok: false; reason: "not_found" | "not_active" }> {
  const appt = await loadAppointment(db, businessId, c.appointmentId);
  if (!appt) return { ok: false, reason: "not_found" };
  if (!ACTIVE.includes(appt.status as (typeof ACTIVE)[number])) return { ok: false, reason: "not_active" };
  const { error } = await db
    .from("appointments")
    .update({ status: "cancelled", cancel_reason: c.reason?.slice(0, 300) ?? null })
    .eq("business_id", businessId)
    .eq("id", appt.id);
  if (error) throw new Error(`No se pudo cancelar: ${error.message}`);
  return { ok: true, start: new Date(appt.starts_at) };
}
