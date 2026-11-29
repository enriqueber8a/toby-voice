import "server-only";
import { checkAvailability, cancelBooking, createBooking, findUpcoming, rescheduleBooking } from "@/lib/booking";
import { loadBusinessContext, type BusinessContext, type Db } from "@/lib/business-data";
import { lastFour, normalizePhone } from "@/lib/phone";
import { joinOptions, spokenDateTime, spokenPrice, spokenTime, weekdayName } from "@/lib/speech";
import { formatIsoWithOffset, parseFlexibleDate, parseFlexibleDateTime, toLocalDate } from "@/lib/time";
import type { Slot } from "@/lib/availability";
import type { ToolInput, ToolName } from "./schemas";

/**
 * Lógica de cada server tool. Respuestas CORTAS pensadas para el LLM, con un
 * campo `say` (texto sugerido para decir en voz). Nunca inventan datos: si
 * algo no existe, lo dicen.
 */

export type ToolResult = Record<string, unknown> & { say?: string };
export type ToolEffects = { bookingCreated?: string; bookingCancelled?: string; messageTaken?: string };
export type ToolOutcome = { result: ToolResult; effects?: ToolEffects };

type Env = { db: Db; now: Date; ctx: BusinessContext };

function slotOut(s: Slot, tz: string) {
  return { start: formatIsoWithOffset(s.start, tz), staff_id: s.staffId, staff_name: s.staffName };
}

function sayOptions(slots: Slot[], tz: string, now: Date, withStaff: boolean): string {
  const opts = slots.slice(0, 3).map((s) => `${spokenDateTime(s.start, tz, now)}${withStaff ? ` con ${s.staffName}` : ""}`);
  return joinOptions(opts);
}

/** El teléfono de quien llama manda sobre el que diga el LLM (privacidad). */
function customerPhone(input: { caller_phone?: string; customer_phone?: string }): string | null {
  return normalizePhone(input.caller_phone) ?? normalizePhone(input.customer_phone);
}

async function checkAvailabilityTool(env: Env, i: ToolInput<"check_availability">): Promise<ToolOutcome> {
  const tz = env.ctx.business.timezone;
  const dateFrom = parseFlexibleDate(i.date_from, tz);
  if (!dateFrom) return { result: { error: "fecha_invalida", say: "¿Para qué día te gustaría tu cita?" } };
  const dateTo = i.date_to ? (parseFlexibleDate(i.date_to, tz) ?? undefined) : undefined;

  const r = await checkAvailability(env.db, env.ctx.business.id, {
    service: i.service,
    dateFrom,
    dateTo,
    staffName: i.staff_name,
    partOfDay: i.part_of_day,
    now: env.now,
  });

  switch (r.kind) {
    case "service_not_found":
      return {
        result: {
          error: "servicio_no_encontrado",
          services: env.ctx.services.map((s) => s.name),
          say: `No manejamos ese servicio. Tenemos ${joinOptions(env.ctx.services.slice(0, 6).map((s) => s.name.toLowerCase()))}. ¿Te interesa alguno?`,
        },
      };
    case "service_ambiguous":
      return {
        result: {
          error: "servicio_ambiguo",
          options: r.options.map((s) => ({ service_id: s.id, name: s.name })),
          say: `¿Te refieres a ${joinOptions(r.options.map((s) => s.name.toLowerCase()))}?`,
        },
      };
    case "staff_not_found":
      return {
        result: {
          error: "staff_no_encontrado",
          staff: r.staffNames,
          say: `En el equipo están ${joinOptions(r.staffNames, "y")}. ¿Con quién te gustaría?`,
        },
      };
    case "staff_cannot_do_service":
      return {
        result: {
          error: "staff_no_hace_servicio",
          say: `${r.staffName} no hace ${r.service.name.toLowerCase()}. ¿Te busco con alguien más del equipo?`,
        },
      };
    case "ok": {
      const s = r.service;
      const base = {
        service_id: s.id,
        service_name: s.name,
        duration_min: s.duration_min,
        price_mxn: s.price_mxn === null ? null : Number(s.price_mxn),
        slots: r.slots.map((x) => slotOut(x, tz)),
      };
      if (r.slots.length === 0) {
        return { result: { ...base, say: `No tengo lugar para ${s.name.toLowerCase()} en esas fechas. ¿Quieres que busque otro día?` } };
      }
      const sameDay = toLocalDate(r.slots[0]!.start, tz) === dateFrom;
      const intro = sameDay ? "Tengo" : "Ese día ya no tengo lugar, pero tengo";
      return {
        result: {
          ...base,
          say: `${intro} ${sayOptions(r.slots, tz, env.now, !r.staffName)}. El ${s.name.toLowerCase()} cuesta ${spokenPrice(base.price_mxn)}. ¿Cuál te queda mejor?`,
        },
      };
    }
  }
}

async function createBookingTool(env: Env, i: ToolInput<"create_booking">): Promise<ToolOutcome> {
  const tz = env.ctx.business.timezone;
  const start = parseFlexibleDateTime(i.start, tz);
  if (!start) return { result: { ok: false, reason: "fecha_invalida", say: "Perdón, no entendí el horario. ¿Me lo repites?" } };
  const phone = customerPhone(i);
  if (!phone) {
    return { result: { ok: false, reason: "telefono_invalido", say: "¿Me compartes un número de WhatsApp a diez dígitos para mandarte la confirmación?" } };
  }

  const r = await createBooking(env.db, env.ctx.business.id, {
    serviceId: i.service_id,
    staffId: i.staff_id,
    start,
    customerName: i.customer_name,
    customerPhone: phone,
    conversationId: i.conversation_id,
    now: env.now,
  });

  if (r.ok) {
    return {
      result: {
        ok: true,
        appointment_id: r.appointmentId,
        say: `¡Listo, ${i.customer_name.split(" ")[0]}! Quedó tu ${r.service.name.toLowerCase()} con ${r.staffName} ${spokenDateTime(r.start, tz, env.now)}. Te llegará la confirmación por WhatsApp al número que termina en ${lastFour(phone)}.`,
      },
      effects: { bookingCreated: r.appointmentId },
    };
  }

  const alternatives = r.alternatives.map((s) => slotOut(s, tz));
  const reasons: Record<typeof r.reason, string> = {
    slot_taken: "Uy, ese horario se acaba de ocupar.",
    outside_hours: "Ese horario no está disponible.",
    invalid_staff: "Esa persona no hace ese servicio.",
    invalid_service: "No encontré ese servicio.",
    invalid_phone: "Ese número no parece válido.",
  };
  const tail = r.alternatives.length
    ? ` Te puedo ofrecer ${sayOptions(r.alternatives, tz, env.now, true)}. ¿Alguno te sirve?`
    : " ¿Quieres que busque otro día?";
  return { result: { ok: false, reason: r.reason, alternatives, say: reasons[r.reason] + tail } };
}

async function findBookingTool(env: Env, i: ToolInput<"find_booking">): Promise<ToolOutcome> {
  const tz = env.ctx.business.timezone;
  const phone = customerPhone(i);
  if (!phone) return { result: { appointments: [], say: "¿A qué número quedó registrada tu cita?" } };
  const list = await findUpcoming(env.db, env.ctx.business.id, phone, env.now);
  const appointments = list.map((a) => ({
    id: a.id,
    service: a.serviceName,
    staff: a.staffName,
    start: formatIsoWithOffset(a.start, tz),
  }));
  if (list.length === 0) {
    return { result: { appointments, say: "No encuentro citas próximas con este número. ¿Quieres agendar una?" } };
  }
  const first = list[0]!;
  const say =
    list.length === 1
      ? `Tienes ${first.serviceName.toLowerCase()} con ${first.staffName} ${spokenDateTime(first.start, tz, env.now)}. ¿Qué quieres hacer con ella?`
      : `Tienes ${list.length} citas; la próxima es ${first.serviceName.toLowerCase()} ${spokenDateTime(first.start, tz, env.now)}. ¿Cuál quieres cambiar?`;
  return { result: { appointments, say } };
}

/** La cita debe ser de quien llama (si conocemos su número). */
async function ownsAppointment(env: Env, appointmentId: string, callerPhone?: string): Promise<boolean> {
  const phone = normalizePhone(callerPhone);
  if (!phone) return true; // pruebas desde el widget web: sin número de origen
  const { data } = await env.db
    .from("appointments")
    .select("id, customers!inner(phone_e164)")
    .eq("business_id", env.ctx.business.id)
    .eq("id", appointmentId)
    .eq("customers.phone_e164", phone)
    .maybeSingle();
  return !!data;
}

async function rescheduleTool(env: Env, i: ToolInput<"reschedule_booking">): Promise<ToolOutcome> {
  const tz = env.ctx.business.timezone;
  if (!(await ownsAppointment(env, i.appointment_id, i.caller_phone))) {
    return { result: { ok: false, reason: "no_encontrada", say: "No encuentro esa cita con tu número. ¿Me confirmas el día que la tenías?" } };
  }
  const newStart = parseFlexibleDateTime(i.new_start, tz);
  if (!newStart) return { result: { ok: false, reason: "fecha_invalida", say: "¿A qué día y hora la quieres mover?" } };
  const r = await rescheduleBooking(env.db, env.ctx.business.id, {
    appointmentId: i.appointment_id,
    newStart,
    staffId: i.staff_id,
    now: env.now,
  });
  if (r.ok) {
    return {
      result: { ok: true, say: `Listo, moví tu ${r.serviceName.toLowerCase()} a ${spokenDateTime(r.start, tz, env.now)} con ${r.staffName}.` },
      effects: { bookingCreated: i.appointment_id },
    };
  }
  const alternatives = r.alternatives.map((s) => slotOut(s, tz));
  const tail = r.alternatives.length ? ` Tengo ${sayOptions(r.alternatives, tz, env.now, true)}. ¿Te sirve alguno?` : "";
  const msg = r.reason === "slot_taken" || r.reason === "outside_hours" ? "Ese horario no está disponible." : "No pude mover esa cita.";
  return { result: { ok: false, reason: r.reason, alternatives, say: msg + tail } };
}

async function cancelTool(env: Env, i: ToolInput<"cancel_booking">): Promise<ToolOutcome> {
  const tz = env.ctx.business.timezone;
  if (!(await ownsAppointment(env, i.appointment_id, i.caller_phone))) {
    return { result: { ok: false, say: "No encuentro esa cita con tu número." } };
  }
  const r = await cancelBooking(env.db, env.ctx.business.id, { appointmentId: i.appointment_id, reason: i.reason });
  if (!r.ok) return { result: { ok: false, say: "Esa cita ya no está activa." } };
  const policy = env.ctx.business.policies ? ` Te recuerdo nuestra política: ${env.ctx.business.policies.split(".")[0]}.` : "";
  return {
    result: { ok: true, policy: env.ctx.business.policies, say: `Listo, cancelé tu cita de ${spokenDateTime(r.start, tz, env.now)}.${policy}` },
    effects: { bookingCancelled: i.appointment_id },
  };
}

export function hoursSummary(ctx: BusinessContext): string {
  const days = [1, 2, 3, 4, 5, 6, 0].map((d) => {
    const rows = ctx.hours.filter((h) => h.weekday === d && !h.closed && h.opens && h.closes);
    if (rows.length === 0) return `${weekdayName(d)}: cerrado`;
    return `${weekdayName(d)}: ${rows.map((r) => `${r.opens!.slice(0, 5)} a ${r.closes!.slice(0, 5)}`).join(" y ")}`;
  });
  return days.join("; ");
}

export function hoursToday(ctx: BusinessContext, now: Date): string {
  const tz = ctx.business.timezone;
  const today = toLocalDate(now, tz);
  if (ctx.closures.includes(today)) return "hoy está cerrado";
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
  const rows = ctx.hours.filter((h) => h.weekday === weekday && !h.closed && h.opens && h.closes);
  if (rows.length === 0) return "hoy está cerrado";
  const fmt = (t: string) => {
    const [h, m] = t.split(":").map(Number);
    return spokenTime(new Date(Date.UTC(2000, 0, 1, h!, m!)), "UTC").replace(/^a las? /, "");
  };
  return rows.map((r) => `de ${fmt(r.opens!)} a ${fmt(r.closes!)}`).join(" y ");
}

export function servicesList(ctx: BusinessContext): string {
  return ctx.services
    .map((s) => `${s.name} (${s.duration_min} min, ${s.price_mxn === null ? "precio por confirmar" : `$${Number(s.price_mxn)}`})`)
    .join("; ");
}

async function businessInfoTool(env: Env, i: ToolInput<"get_business_info">): Promise<ToolOutcome> {
  const { business } = env.ctx;
  const upcomingClosures = env.ctx.closures.filter((d) => d >= toLocalDate(env.now, business.timezone)).slice(0, 3);
  const answers: Record<typeof i.topic, string> = {
    precios: env.ctx.services.map((s) => `${s.name}: ${spokenPrice(s.price_mxn === null ? null : Number(s.price_mxn))}`).join(". "),
    servicios: servicesList(env.ctx),
    horarios: `${hoursSummary(env.ctx)}.${upcomingClosures.length ? ` Cerramos: ${upcomingClosures.join(", ")}.` : ""} Hoy: ${hoursToday(env.ctx, env.now)}.`,
    ubicacion: [business.address, business.maps_url].filter(Boolean).join(". ") || "No tengo la dirección registrada.",
    politicas: business.policies ?? "No hay políticas registradas.",
    otro: env.ctx.faq.map((f) => `P: ${f.question} R: ${f.answer}`).join("\n") || "No tengo más información registrada.",
  };
  return {
    result: {
      answer: answers[i.topic],
      faq: i.topic === "otro" ? undefined : env.ctx.faq.slice(0, 5),
      note: "Responde solo con esta información. Si no está aquí, ofrece tomar un recado o transferir.",
    },
  };
}

async function takeMessageTool(env: Env, i: ToolInput<"take_message">): Promise<ToolOutcome> {
  const phone = normalizePhone(i.callback_phone) ?? normalizePhone(i.caller_phone);
  const { data: call } = i.conversation_id
    ? await env.db.from("calls").select("id").eq("business_id", env.ctx.business.id).eq("conversation_id", i.conversation_id).maybeSingle()
    : { data: null };
  const { data, error } = await env.db
    .from("messages_taken")
    .insert({
      business_id: env.ctx.business.id,
      call_id: call?.id ?? null,
      conversation_id: i.conversation_id ?? null,
      caller_name: i.caller_name,
      caller_e164: phone,
      body: i.message,
    })
    .select("id")
    .single();
  if (error) throw new Error(`No se pudo guardar el recado: ${error.message}`);
  return {
    result: { ok: true, say: `Listo, ${i.caller_name.split(" ")[0]}, ya le dejé tu recado a ${env.ctx.business.name}. Te contactarán pronto.` },
    effects: { messageTaken: data.id },
  };
}

const handlers: { [K in ToolName]: (env: Env, input: ToolInput<K>) => Promise<ToolOutcome> } = {
  check_availability: checkAvailabilityTool,
  create_booking: createBookingTool,
  find_booking: findBookingTool,
  reschedule_booking: rescheduleTool,
  cancel_booking: cancelTool,
  get_business_info: businessInfoTool,
  take_message: takeMessageTool,
};

export async function runTool<K extends ToolName>(
  name: K,
  input: ToolInput<K>,
  deps: { db: Db; now?: Date },
): Promise<ToolOutcome | { notFound: true }> {
  let ctx: BusinessContext;
  try {
    ctx = await loadBusinessContext(deps.db, input.business_id);
  } catch {
    return { notFound: true };
  }
  if (input.agent_id && ctx.business.elevenlabs_agent_id && input.agent_id !== ctx.business.elevenlabs_agent_id) {
    return { notFound: true };
  }
  return handlers[name]({ db: deps.db, now: deps.now ?? new Date(), ctx }, input);
}
