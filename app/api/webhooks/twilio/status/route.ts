import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getServerEnv } from "@/lib/env.server";
import { createAdminClient } from "@/lib/supabase/admin";
import { publicUrl, readTwilioForm, validateTwilioSignature } from "@/lib/twilio";

/**
 * Callback de estado de mensajes de Twilio (WhatsApp/SMS): actualiza
 * notifications.status. Verifica X-Twilio-Signature antes de todo.
 * https://www.twilio.com/docs/messaging/guides/track-outbound-message-status
 */
const formSchema = z.object({
  MessageSid: z.string().min(10).max(64),
  MessageStatus: z.string().max(32),
  ErrorCode: z.string().max(16).optional(),
});

const STATUS: Record<string, "sent" | "delivered" | "read" | "failed"> = {
  queued: "sent",
  sending: "sent",
  sent: "sent",
  delivered: "delivered",
  read: "read",
  failed: "failed",
  undelivered: "failed",
};

export async function POST(request: NextRequest) {
  const env = getServerEnv();
  if (!env.TWILIO_AUTH_TOKEN) return NextResponse.json({ error: "twilio_no_configurado" }, { status: 503 });
  const params = await readTwilioForm(request);
  const ok = validateTwilioSignature({
    authToken: env.TWILIO_AUTH_TOKEN,
    signature: request.headers.get("x-twilio-signature"),
    url: publicUrl(request.url, env.APP_BASE_URL),
    params,
  });
  if (!ok) return NextResponse.json({ error: "firma_invalida" }, { status: 403 });

  const parsed = formSchema.safeParse(params);
  if (!parsed.success) return NextResponse.json({ ok: true, ignored: true });
  const status = STATUS[parsed.data.MessageStatus];
  if (status) {
    await createAdminClient()
      .from("notifications")
      .update({ status, error: parsed.data.ErrorCode ? `Twilio ${parsed.data.ErrorCode}` : null })
      .eq("provider_sid", parsed.data.MessageSid);
  }
  return new NextResponse(null, { status: 204 });
}
