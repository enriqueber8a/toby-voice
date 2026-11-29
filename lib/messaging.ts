import "server-only";
import type { Db } from "@/lib/business-data";
import { getServerEnv } from "@/lib/env.server";
import { contentVariables, renderTemplate, type TemplateName } from "@/lib/messaging-templates";
import { normalizePhone } from "@/lib/phone";
import { writtenDay, writtenTime } from "@/lib/speech";
import { twilioClient } from "@/lib/twilio";

/**
 * WhatsApp / SMS (sección 7) con Twilio.
 *   - WhatsApp con plantillas aprobadas (ContentSid + ContentVariables).
 *   - Si WhatsApp falla, respaldo por SMS con el mismo texto.
 *   - Cada envío queda en `notifications` (idempotente por cita + tipo).
 * Docs: https://www.twilio.com/docs/whatsapp/tutorial/send-whatsapp-notification-messages-templates
 */

export type SendInput = { to: string; template: TemplateName; vars: string[] };
export type SendResult = { ok: true; sid: string; channel: "whatsapp" | "sms" } | { ok: false; error: string };

export interface MessageSender {
  send(input: SendInput): Promise<SendResult>;
}

const TEMPLATE_ENV = {
  cita_confirmada: "TWILIO_TEMPLATE_CITA_CONFIRMADA",
  recordatorio: "TWILIO_TEMPLATE_RECORDATORIO",
  recado_dueno: "TWILIO_TEMPLATE_RECADO_DUENO",
} as const;

export function createTwilioSender(): MessageSender {
  return {
    async send({ to, template, vars }) {
      const env = getServerEnv();
      if (!env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN) return { ok: false, error: "twilio_no_configurado" };
      const client = twilioClient();
      const statusCallback = `${env.APP_BASE_URL.replace(/\/$/, "")}/api/webhooks/twilio/status`;
      const contentSid = env[TEMPLATE_ENV[template]];
      let waError = "whatsapp_no_configurado";

      if (env.TWILIO_WHATSAPP_FROM && contentSid) {
        try {
          const m = await client.messages.create({
            to: `whatsapp:${to}`,
            from: `whatsapp:${env.TWILIO_WHATSAPP_FROM}`,
            ...(env.TWILIO_MESSAGING_SERVICE_SID ? { messagingServiceSid: env.TWILIO_MESSAGING_SERVICE_SID } : {}),
            contentSid,
            contentVariables: contentVariables(vars),
            statusCallback,
          });
          return { ok: true, sid: m.sid, channel: "whatsapp" };
        } catch (err) {
          waError = err instanceof Error ? err.message : String(err);
        }
      }

      if (env.TWILIO_SMS_FROM) {
        try {
          const m = await client.messages.create({ to, from: env.TWILIO_SMS_FROM, body: renderTemplate(template, vars), statusCallback });
          return { ok: true, sid: m.sid, channel: "sms" };
        } catch (err) {
          return { ok: false, error: `whatsapp: ${waError}; sms: ${err instanceof Error ? err.message : String(err)}` };
        }
      }
      return { ok: false, error: waError };
    },
  };
}

type Kind = "confirmation" | "reminder_24h" | "reminder_2h" | "owner_message" | "cancellation";

async function record(
  db: Db,
  row: { business_id: string; appointment_id?: string | null; kind: Kind; to_e164: string },
  send: () => Promise<SendResult>,
): Promise<"sent" | "skipped" | "failed"> {
  // Reserva primero: el índice único (appointment_id, kind) evita duplicados entre reintentos/instancias.
  const { data: reserved, error } = await db
    .from("notifications")
    .insert({ ...row, channel: "whatsapp", status: "pending" })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") return "skipped";
    throw new Error(`No se pudo registrar la notificación: ${error.message}`);
  }
  const r = await send();
  await db
    .from("notifications")
    .update(
      r.ok
        ? { status: "sent", channel: r.channel, provider_sid: r.sid, sent_at: new Date().toISOString(), error: null }
        : { status: "failed", error: r.error.slice(0, 500) },
    )
    .eq("id", reserved.id);
  return r.ok ? "sent" : "failed";
}

async function loadAppointment(db: Db, businessId: string, appointmentId: string) {
  const { data } = await db
    .from("appointments")
    .select("id, starts_at, status, customers(name, phone_e164), services(name), staff(name), businesses(name, address, timezone)")
    .eq("business_id", businessId)
    .eq("id", appointmentId)
    .maybeSingle();
  return data;
}

function appointmentVars(a: NonNullable<Awaited<ReturnType<typeof loadAppointment>>>): string[] {
  const tz = a.businesses?.timezone ?? "America/Tijuana";
  const start = new Date(a.starts_at);
  return [
    a.customers?.name?.split(" ")[0] || "hola",
    a.services?.name?.toLowerCase() ?? "tu servicio",
    a.staff?.name ?? "nuestro equipo",
    writtenDay(start, tz),
    writtenTime(start, tz),
    a.businesses?.name ?? "",
  ];
}

export async function sendAppointmentMessage(
  db: Db,
  sender: MessageSender,
  businessId: string,
  appointmentId: string,
  kind: "confirmation" | "reminder_24h" | "reminder_2h",
): Promise<"sent" | "skipped" | "failed"> {
  const a = await loadAppointment(db, businessId, appointmentId);
  if (!a || !["booked", "confirmed"].includes(a.status)) return "skipped";
  const to = normalizePhone(a.customers?.phone_e164);
  if (!to) return "skipped";
  const template: TemplateName = kind === "confirmation" ? "cita_confirmada" : "recordatorio";
  return record(db, { business_id: businessId, appointment_id: a.id, kind, to_e164: to }, () =>
    sender.send({ to, template, vars: appointmentVars(a) }),
  );
}

/** Aviso al dueño (recado nuevo o queja) a su celular de transferencia. */
export async function notifyOwner(db: Db, sender: MessageSender, businessId: string, msg: { name: string; phone: string; body: string }) {
  const { data: b } = await db.from("businesses").select("transfer_phone_e164").eq("id", businessId).single();
  const to = normalizePhone(b?.transfer_phone_e164);
  if (!to) return "skipped" as const;
  return record(db, { business_id: businessId, kind: "owner_message", to_e164: to }, () =>
    sender.send({ to, template: "recado_dueno", vars: [msg.name, msg.phone, msg.body.slice(0, 400)] }),
  );
}
