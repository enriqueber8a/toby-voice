import "server-only";
import { syncAppointmentToGoogle } from "@/lib/google-calendar";
import { createTwilioSender, notifyOwner, sendAppointmentMessage, type MessageSender } from "@/lib/messaging";
import { createAdminClient } from "@/lib/supabase/admin";
import { fmtPhone } from "@/lib/format";

/**
 * Efectos de las tools y webhooks (se ejecutan con `after()`, sin sumar
 * latencia a la llamada). Nunca lanzan: un fallo de mensajería no debe
 * romper la reserva.
 */
export type BookingEvent = { businessId: string; appointmentId: string };
export type MessageEvent = { businessId: string; messageId: string };
export type CallAlertEvent = { businessId: string; callId: string };

let senderOverride: MessageSender | null = null;
/** Solo pruebas. */
export function setSenderForTests(s: MessageSender | null) {
  senderOverride = s;
}
const sender = () => senderOverride ?? createTwilioSender();

async function safe(what: string, fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (err) {
    console.error(`[notify] ${what} falló`, err);
  }
}

export const notify = {
  bookingCreated: (e: BookingEvent) =>
    Promise.all([
      safe("bookingCreated", () => sendAppointmentMessage(createAdminClient(), sender(), e.businessId, e.appointmentId, "confirmation")),
      safe("googleSync", () => syncAppointmentToGoogle(createAdminClient(), e.businessId, e.appointmentId)),
    ]).then(() => undefined),

  /** Al mover una cita se reenvía la confirmación y los recordatorios se recalculan. */
  bookingRescheduled: (e: BookingEvent) =>
    safe("bookingRescheduled", async () => {
      const db = createAdminClient();
      await db.from("notifications").delete().eq("business_id", e.businessId).eq("appointment_id", e.appointmentId)
        .in("kind", ["confirmation", "reminder_24h", "reminder_2h"]);
      await sendAppointmentMessage(db, sender(), e.businessId, e.appointmentId, "confirmation");
      await safe("googleSync", () => syncAppointmentToGoogle(db, e.businessId, e.appointmentId));
    }),

  bookingCancelled: (e: BookingEvent) => safe("googleSync", () => syncAppointmentToGoogle(createAdminClient(), e.businessId, e.appointmentId)),

  messageTaken: (e: MessageEvent) =>
    safe("messageTaken", async () => {
      const db = createAdminClient();
      const { data: m } = await db.from("messages_taken").select("caller_name, caller_e164, body").eq("business_id", e.businessId).eq("id", e.messageId).single();
      if (m) await notifyOwner(db, sender(), e.businessId, { name: m.caller_name ?? "Sin nombre", phone: fmtPhone(m.caller_e164), body: m.body });
    }),

  /** Queja o recado detectado al terminar la llamada (si el recado ya avisó, no se duplica). */
  callAlert: (e: CallAlertEvent) =>
    safe("callAlert", async () => {
      const db = createAdminClient();
      const { data: c } = await db.from("calls").select("caller_e164, summary, complaint, outcome, customers(name)").eq("business_id", e.businessId).eq("id", e.callId).single();
      if (!c || (!c.complaint && c.outcome !== "message")) return;
      if (c.outcome === "message" && !c.complaint) return; // ya avisó take_message
      await notifyOwner(db, sender(), e.businessId, {
        name: c.customers?.name ?? "Cliente",
        phone: fmtPhone(c.caller_e164),
        body: `QUEJA. ${c.summary ?? "Revisa la llamada en tu panel."}`,
      });
    }),
};
