import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/types/database";

export const BUSINESS_COOKIE = "toby_business";

export type Membership = { role: "owner" | "staff"; business: Tables<"businesses"> };

/** Usuario de la sesión (validado con Supabase Auth). */
export const getUser = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return data.user;
});

export async function requireUser() {
  const user = await getUser();
  if (!user) redirect("/login");
  return user;
}

/** Membresías del usuario (RLS: solo las suyas). */
export const getMemberships = cache(async (): Promise<Membership[]> => {
  const user = await getUser();
  if (!user) return [];
  const supabase = await createClient();
  const { data } = await supabase
    .from("users_businesses")
    .select("role, businesses(*)")
    .eq("user_id", user.id)
    .order("created_at");
  return (data ?? [])
    .filter((m) => m.businesses)
    .map((m) => ({ role: m.role as Membership["role"], business: m.businesses! }));
});

/**
 * Negocio activo del panel. El ID de la cookie solo ELIGE entre las
 * membresías reales del usuario; nunca da acceso por sí mismo.
 */
export const getActiveMembership = cache(async (): Promise<Membership | null> => {
  const memberships = await getMemberships();
  if (memberships.length === 0) return null;
  const chosen = (await cookies()).get(BUSINESS_COOKIE)?.value;
  return memberships.find((m) => m.business.id === chosen) ?? memberships[0]!;
});

export async function requireBusiness(opts: { owner?: boolean; allowOnboarding?: boolean } = {}) {
  await requireUser();
  const m = await getActiveMembership();
  if (!m) redirect("/onboarding");
  if (!opts.allowOnboarding && m.business.onboarding_step < 5) redirect("/onboarding");
  if (opts.owner && m.role !== "owner") redirect("/dashboard?aviso=solo-dueno");
  return m;
}
