import { z } from "zod";

/**
 * Variables de entorno (sección 9).
 *
 * - `getPublicEnv()`: solo NEXT_PUBLIC_*, segura en el navegador. Se leen con
 *   `process.env.NEXT_PUBLIC_X` literal para que Next las incruste al compilar.
 * - `parseServerEnv()`: todas; la usa `lib/env.server.ts` (server-only).
 *
 * Supabase es obligatorio siempre. Los secretos de webhooks/tools/cron son
 * obligatorios en producción. Las credenciales de ElevenLabs, Twilio y Google
 * son opcionales al arrancar: cada integración las exige al usarse (ver
 * `requireServerEnv`) para que la app corra en local sin cuentas pagadas.
 */

const optional = z
  .string()
  .optional()
  .transform((v) => (v === undefined || v.trim() === "" ? undefined : v));

export const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url({ error: "NEXT_PUBLIC_SUPABASE_URL debe ser una URL" }),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z
    .string({ error: "Falta NEXT_PUBLIC_SUPABASE_ANON_KEY" })
    .min(1, "Falta NEXT_PUBLIC_SUPABASE_ANON_KEY"),
});

const PROD_SECRETS = ["ELEVENLABS_WEBHOOK_SECRET", "AGENT_TOOL_SECRET", "CRON_SECRET"] as const;

export const serverEnvSchema = publicEnvSchema
  .extend({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    SUPABASE_SERVICE_ROLE_KEY: z.string().min(1, "Falta SUPABASE_SERVICE_ROLE_KEY"),
    APP_BASE_URL: z.url().default("http://localhost:3000"),
    ELEVENLABS_API_KEY: optional,
    ELEVENLABS_WEBHOOK_SECRET: optional,
    ELEVENLABS_TOOL_IDS: optional,
    ELEVENLABS_TOOL_SECRET_ID: optional,
    AGENT_TOOL_SECRET: optional,
    TWILIO_ACCOUNT_SID: optional,
    TWILIO_AUTH_TOKEN: optional,
    TWILIO_WHATSAPP_FROM: optional,
    TWILIO_SMS_FROM: optional,
    TWILIO_MESSAGING_SERVICE_SID: optional,
    TWILIO_TEMPLATE_CITA_CONFIRMADA: optional,
    TWILIO_TEMPLATE_RECORDATORIO: optional,
    TWILIO_TEMPLATE_RECADO_DUENO: optional,
    GOOGLE_CLIENT_ID: optional,
    GOOGLE_CLIENT_SECRET: optional,
    /** Llave para firmar el `state` de OAuth (si falta se usa CRON_SECRET). */
    OAUTH_STATE_SECRET: optional,
    CRON_SECRET: optional,
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV !== "production") return;
    for (const key of PROD_SECRETS) {
      const value = env[key];
      if (!value || value.length < 24) {
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: `${key} es obligatoria en producción (mínimo 24 caracteres)`,
        });
      }
    }
  });

export type PublicEnv = z.infer<typeof publicEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

function format(error: z.ZodError): string {
  return error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
}

export function parsePublicEnv(source: Record<string, string | undefined>): PublicEnv {
  const result = publicEnvSchema.safeParse(source);
  if (!result.success) {
    throw new Error(`Variables de entorno públicas inválidas:\n${format(result.error)}`);
  }
  return result.data;
}

export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  const result = serverEnvSchema.safeParse(source);
  if (!result.success) {
    throw new Error(`Variables de entorno inválidas:\n${format(result.error)}`);
  }
  return result.data;
}

let cachedPublic: PublicEnv | undefined;

export function getPublicEnv(): PublicEnv {
  cachedPublic ??= parsePublicEnv({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });
  return cachedPublic;
}
