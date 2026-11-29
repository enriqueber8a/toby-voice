import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getServerEnv } from "@/lib/env.server";
import type { Database } from "@/types/database";

let client: SupabaseClient<Database> | undefined;

/**
 * Cliente con service_role: IGNORA RLS. Único lugar donde se usa esa llave.
 * Lo usan los webhooks de ElevenLabs/Twilio, las server tools del agente y el
 * cron: no hay un usuario detrás, así que el aislamiento por negocio lo
 * garantiza el código filtrando SIEMPRE por business_id resuelto en el servidor.
 */
export function createAdminClient(): SupabaseClient<Database> {
  if (!client) {
    const env = getServerEnv();
    client = createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}
