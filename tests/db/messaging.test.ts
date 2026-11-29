import { NextRequest } from "next/server";
import twilio from "twilio";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as inbound } from "@/app/api/webhooks/twilio/inbound/route";
import { GET as cron } from "@/app/api/cron/reminders/route";
import { createBooking } from "@/lib/booking";
import { invalidateBusinessCache } from "@/lib/business-data";
import { sendAppointmentMessage, type MessageSender, type SendInput } from "@/lib/messaging";
import { notify, setSenderForTests } from "@/lib/notify";
import { runReminders } from "@/lib/reminders";
import { addMinutes } from "@/lib/time";
import { cleanupTestAppointments, ids, serviceClient, testWednesday, TEST_TAG } from "./helpers";

const db = serviceClient();
const sent: SendInput[] = [];
const fake: MessageSender = { send: async (i) => (sent.push(i), { ok: true, sid: `SMtest${Date.now()}${sent.length}`, channel: "whatsapp" }) };
const phone = () => `+52664${Math.floor(1_000_000 + Math.random() * 8_999_999)}`;

const day = testWednesday(); // un solo día por archivo; horas separadas para no chocar con el margen

async function book(time: string, p = phone()) {
  const [h, m] = time.split(":").map(Number);
  const { zonedToUtc } = await import("@/lib/time");
  const r = await createBooking(db, ids.chuy, {
    serviceId: ids.services.corte, staffId: ids.staff.memo, start: zonedToUtc(day, h! * 60 + m!, "America/Tijuana"),
    customerName: "Mensaje Prueba", customerPhone: p, conversationId: `${TEST_TAG}-msg-${Math.random()}`,
  });
  if (!r.ok) throw new Error(`no se pudo reservar: ${r.reason}`);
  return { id: r.appointmentId, phone: p };
}

beforeAll(() => {
  invalidateBusinessCache(ids.chuy);
  setSenderForTests(fake);
});
afterAll(async () => {
  setSenderForTests(null);
  await db.from("notifications").delete().like("provider_sid", "SMtest%");
  await cleanupTestAppointments();
});

describe("confirmación por WhatsApp", () => {
  it("manda una sola confirmación por cita (idempotente)", async () => {
    const a = await book("11:00");
    sent.length = 0;
    expect(await sendAppointmentMessage(db, fake, ids.chuy, a.id, "confirmation")).toBe("sent");
    expect(await sendAppointmentMessage(db, fake, ids.chuy, a.id, "confirmation")).toBe("skipped");
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: a.phone, template: "cita_confirmada" });
    expect(sent[0]!.vars.slice(0, 3)).toEqual(["Mensaje", "corte de caballero", "Memo"]);
    const { data } = await db.from("notifications").select("status, channel").eq("appointment_id", a.id).single();
    expect(data).toEqual({ status: "sent", channel: "whatsapp" });
  });

  it("si Twilio falla queda registrado como fallido", async () => {
    const a = await book("10:00");
    const failing: MessageSender = { send: async () => ({ ok: false, error: "63016 fuera de ventana" }) };
    expect(await sendAppointmentMessage(db, failing, ids.chuy, a.id, "confirmation")).toBe("failed");
    const { data } = await db.from("notifications").select("status, error").eq("appointment_id", a.id).single();
    expect(data).toEqual({ status: "failed", error: "63016 fuera de ventana" });
  });

  it("reprogramar reenvía la confirmación", async () => {
    const a = await book("14:00");
    await notify.bookingCreated({ businessId: ids.chuy, appointmentId: a.id });
    sent.length = 0;
    await notify.bookingRescheduled({ businessId: ids.chuy, appointmentId: a.id });
    expect(sent).toHaveLength(1);
  });

  it("un recado avisa al dueño en su celular", async () => {
    const { data: m } = await db.from("messages_taken").insert({ business_id: ids.chuy, caller_name: "Laura", caller_e164: "+526645551234", body: "Quiere cotizar.", conversation_id: `${TEST_TAG}-rec` }).select("id").single();
    sent.length = 0;
    await notify.messageTaken({ businessId: ids.chuy, messageId: m!.id });
    expect(sent[0]).toMatchObject({ to: "+526649990001", template: "recado_dueno" });
    expect(sent[0]!.vars[2]).toBe("Quiere cotizar.");
    await db.from("messages_taken").delete().eq("id", m!.id);
  });
});

describe("recordatorios", () => {
  it("manda el de 24 h solo en su ventana y una vez", async () => {
    const a = await book("13:00");
    const { data: appt } = await db.from("appointments").select("starts_at").eq("id", a.id).single();
    const start = new Date(appt!.starts_at);
    sent.length = 0;
    await runReminders(db, fake, addMinutes(start, -24 * 60));
    expect(sent.filter((s) => s.to === a.phone && s.template === "recordatorio")).toHaveLength(1);
    await runReminders(db, fake, addMinutes(start, -24 * 60 + 15));
    expect(sent.filter((s) => s.to === a.phone)).toHaveLength(1);
    await runReminders(db, fake, addMinutes(start, -120));
    expect(sent.filter((s) => s.to === a.phone)).toHaveLength(2); // el de 2 h
  });

  it("el cron exige CRON_SECRET", async () => {
    const res = await cron(new NextRequest("http://localhost/api/cron/reminders", { headers: { authorization: "Bearer malo" } }));
    expect(res.status).toBe(401);
  });
});

describe("respuestas entrantes", () => {
  const TOKEN = process.env.TWILIO_AUTH_TOKEN!;
  const URL_PUBLIC = "https://toby.example.com/api/webhooks/twilio/inbound";
  async function reply(from: string, body: string, sig?: string) {
    const params = { From: `whatsapp:${from}`, Body: body, To: "whatsapp:+14155238886" };
    const req = new NextRequest("http://localhost:3000/api/webhooks/twilio/inbound", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", "x-twilio-signature": sig ?? twilio.getExpectedTwilioSignature(TOKEN, URL_PUBLIC, params) },
      body: new URLSearchParams(params).toString(),
    });
    const res = await inbound(req);
    return { status: res.status, text: await res.text() };
  }

  it("rechaza firmas inválidas", async () => {
    expect((await reply("+526641110001", "CANCELAR", "falsa")).status).toBe(403);
  });

  it("CONFIRMAR confirma y CANCELAR cancela la cita del número", async () => {
    const a = await book("15:00");
    await sendAppointmentMessage(db, fake, ids.chuy, a.id, "confirmation");
    const c = await reply(a.phone, "Confirmar");
    expect(c.text).toMatch(/quedó confirmada/);
    expect((await db.from("appointments").select("status").eq("id", a.id).single()).data?.status).toBe("confirmed");
    const x = await reply(a.phone, "CANCELAR");
    expect(x.text).toMatch(/cancelamos tu cita/);
    expect((await db.from("appointments").select("status").eq("id", a.id).single()).data?.status).toBe("cancelled");
  });

  it("un número sin citas recibe ayuda", async () => {
    expect((await reply(phone(), "cancelar")).text).toMatch(/No encontramos una cita/);
  });
});
