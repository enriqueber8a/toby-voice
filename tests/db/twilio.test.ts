import { NextRequest } from "next/server";
import twilio from "twilio";
import { afterAll, describe, expect, it } from "vitest";
import { POST } from "@/app/api/webhooks/twilio/status/route";
import { ids, serviceClient } from "./helpers";

const db = serviceClient();
const TOKEN = process.env.TWILIO_AUTH_TOKEN!;
const URL_PUBLIC = "https://toby.example.com/api/webhooks/twilio/status";
const sid = `SMtest${Date.now()}`;

afterAll(async () => {
  await db.from("notifications").delete().like("provider_sid", "SMtest%");
});

async function send(params: Record<string, string>, signature?: string) {
  const sig = signature ?? twilio.getExpectedTwilioSignature(TOKEN, URL_PUBLIC, params);
  const req = new NextRequest("http://localhost:3000/api/webhooks/twilio/status", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", "x-twilio-signature": sig },
    body: new URLSearchParams(params).toString(),
  });
  return POST(req);
}

describe("webhook de estado de Twilio", () => {
  it("rechaza firmas inválidas", async () => {
    const res = await send({ MessageSid: sid, MessageStatus: "delivered" }, "firma-falsa");
    expect(res.status).toBe(403);
  });

  it("actualiza el estado de la notificación con firma válida (URL pública)", async () => {
    await db.from("notifications").insert({ business_id: ids.chuy, channel: "whatsapp", kind: "owner_message", provider_sid: sid, status: "sent" });
    expect((await send({ MessageSid: sid, MessageStatus: "delivered", AccountSid: "AC1" })).status).toBe(204);
    const { data } = await db.from("notifications").select("status").eq("provider_sid", sid).single();
    expect(data?.status).toBe("delivered");
    await send({ MessageSid: sid, MessageStatus: "undelivered", ErrorCode: "63016" });
    const { data: failed } = await db.from("notifications").select("status, error").eq("provider_sid", sid).single();
    expect(failed).toEqual({ status: "failed", error: "Twilio 63016" });
  });
});
