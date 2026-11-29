import { NextResponse, type NextRequest } from "next/server";
import { cancelBooking } from "@/lib/booking";
import { getServerEnv } from "@/lib/env.server";
import { parseReply } from "@/lib/messaging-templates";
import { normalizePhone } from "@/lib/phone";
import { writtenDay, writtenTime } from "@/lib/speech";
import { createAdminClient } from "@/lib/supabase/admin";
import { publicUrl, readTwilioForm, validateTwilioSignature } from "@/lib/twilio";

/**
 * Respuestas entrantes por WhatsApp/SMS: "CONFIRMAR" / "CANCELAR" (sección 7).
 * Se actúa sobre la cita más próxima de ese número a la que le mandamos mensaje.
 * Responde con TwiML. https://www.twilio.com/docs/messaging/twiml
 */
function twiml(text: string | null) {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const body = text ? `<Response><Message>${esc(text)}</Message></Response>` : "<Response/>";
  return new NextResponse(`<?xml version="1.0" encoding="UTF-8"?>${body}`, { headers: { "content-type": "text/xml" } });
}

export async function POST(request: NextRequest) {
  const env = getServerEnv();
  if (!env.TWILIO_AUTH_TOKEN) return NextResponse.json({ error: "twilio_no_configurado" }, { status: 503 });
  const params = await readTwilioForm(request);
  const valid = validateTwilioSignature({
    authToken: env.TWILIO_AUTH_TOKEN,
    signature: request.headers.get("x-twilio-signature"),
    url: publicUrl(request.url, env.APP_BASE_URL),
    params,
  });
  if (!valid) return NextResponse.json({ error: "firma_invalida" }, { status: 403 });

  const from = normalizePhone(params.From);
  const intent = parseReply(params.Body ?? "");
  if (!from || !intent) return twiml("Gracias por tu mensaje. Para cambios en tu cita responde CONFIRMAR o CANCELAR, o llámanos.");
  if (intent === "stop") return twiml("Listo, ya no te enviaremos recordatorios.");

  const db = createAdminClient();
  const { data: sent } = await db
    .from("notifications")
    .select("appointment_id, business_id, appointments!inner(id, starts_at, status, businesses(name, timezone))")
    .eq("to_e164", from)
    .not("appointment_id", "is", null)
    .in("appointments.status", ["booked", "confirmed"])
    .gte("appointments.starts_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const appt = sent?.appointments;
  if (!sent || !appt) return twiml("No encontramos una cita próxima con este número. Si necesitas ayuda, llámanos.");
  const tz = appt.businesses?.timezone ?? "America/Tijuana";
  const when = `${writtenDay(new Date(appt.starts_at), tz)} a las ${writtenTime(new Date(appt.starts_at), tz)}`;

  if (intent === "confirm") {
    await db.from("appointments").update({ status: "confirmed" }).eq("business_id", sent.business_id).eq("id", appt.id);
    return twiml(`¡Gracias! Tu cita del ${when} quedó confirmada. Te esperamos en ${appt.businesses?.name ?? "el negocio"}.`);
  }
  const r = await cancelBooking(db, sent.business_id, { appointmentId: appt.id, reason: "Cancelada por WhatsApp" });
  return twiml(r.ok ? `Listo, cancelamos tu cita del ${when}. Si quieres otra fecha, llámanos.` : "Esa cita ya no estaba activa.");
}
