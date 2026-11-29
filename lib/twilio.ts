import "server-only";
import twilio from "twilio";
import { requireServerEnv } from "@/lib/env.server";

/**
 * Twilio: firma de webhooks y cliente REST.
 * Validación con el helper oficial (Twilio recomienda no implementarla a mano):
 * https://www.twilio.com/docs/usage/webhooks/webhooks-security
 */

/** URL pública exacta que Twilio firmó (detrás de Vercel/túnel usa APP_BASE_URL). */
export function publicUrl(requestUrl: string, appBaseUrl: string): string {
  const u = new URL(requestUrl);
  const base = new URL(appBaseUrl);
  u.protocol = base.protocol;
  u.host = base.host;
  return u.toString();
}

/** Valida `X-Twilio-Signature` de un webhook form-encoded. */
export function validateTwilioSignature(opts: {
  authToken: string;
  signature: string | null;
  url: string;
  params: Record<string, string>;
}): boolean {
  if (!opts.signature) return false;
  return twilio.validateRequest(opts.authToken, opts.signature, opts.url, opts.params);
}

/** Lee el cuerpo form-encoded de Twilio como objeto plano. */
export async function readTwilioForm(request: Request): Promise<Record<string, string>> {
  const text = await request.text();
  return Object.fromEntries(new URLSearchParams(text));
}

let client: ReturnType<typeof twilio> | undefined;
export function twilioClient() {
  if (!client) {
    const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN } = requireServerEnv("TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN");
    client = twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN);
  }
  return client;
}
