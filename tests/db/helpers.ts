import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

export type Client = SupabaseClient<Database>;
const noSession = { auth: { persistSession: false, autoRefreshToken: false } } as const;
const url = () => process.env.NEXT_PUBLIC_SUPABASE_URL!;

export const PASSWORD = "toby-demo-2026";

export const ids = {
  chuy: "10000000-0000-4000-a000-000000000001",
  luz: "10000000-0000-4000-a000-000000000002",
  staff: {
    chuy: "20000000-0000-4000-a000-000000000001",
    beto: "20000000-0000-4000-a000-000000000002",
    memo: "20000000-0000-4000-a000-000000000003",
    luz: "20000000-0000-4000-a000-000000000011",
  },
  services: {
    corte: "30000000-0000-4000-a000-000000000001",
    fade: "30000000-0000-4000-a000-000000000002",
    tinte: "30000000-0000-4000-a000-000000000006",
    infantil: "30000000-0000-4000-a000-000000000005",
    luzCorte: "30000000-0000-4000-a000-000000000011",
  },
  customers: { ricardo: "40000000-0000-4000-a000-000000000001" },
} as const;

export const anonClient = (): Client => createClient<Database>(url(), process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, noSession);
export const serviceClient = (): Client => createClient<Database>(url(), process.env.SUPABASE_SERVICE_ROLE_KEY!, noSession);

export async function signIn(email: string): Promise<Client> {
  const c = anonClient();
  const { error } = await c.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw new Error(`login ${email}: ${error.message}`);
  return c;
}

/**
 * Un miércoles 3–8 semanas adelante, distinto en cada corrida, para que las
 * pruebas no choquen con citas de corridas anteriores.
 */
export function testWednesday(): string {
  const now = new Date();
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  d.setUTCDate(d.getUTCDate() + 21 + Math.floor(Math.random() * 5) * 7);
  while (d.getUTCDay() !== 3) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

export const TEST_TAG = `test-${Date.now()}`;

export async function cleanupTestAppointments() {
  await serviceClient().from("appointments").delete().like("conversation_id", "test-%");
}
