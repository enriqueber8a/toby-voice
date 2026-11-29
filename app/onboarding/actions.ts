"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getActiveMembership, requireUser } from "@/lib/auth";
import { invalidateBusinessCache } from "@/lib/business-data";
import { assignPhoneNumber, createElevenLabsPort, provisionAgent } from "@/lib/elevenlabs/client";
import { getServerEnv } from "@/lib/env.server";
import { normalizePhone } from "@/lib/phone";
import { PRESETS } from "@/lib/presets";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type StepState = { error?: string } | undefined;

async function current() {
  await requireUser();
  const m = await getActiveMembership();
  return m;
}

async function advance(businessId: string, step: number) {
  const supabase = await createClient();
  const { data } = await supabase.from("businesses").select("onboarding_step").eq("id", businessId).single();
  if ((data?.onboarding_step ?? 0) < step) await supabase.from("businesses").update({ onboarding_step: step }).eq("id", businessId);
}

const step1 = z.object({
  name: z.string().trim().min(2, "Escribe el nombre del negocio.").max(80),
  vertical: z.enum(["barberia", "peluqueria", "spa", "consultorio", "otro"]),
  timezone: z.enum(["America/Tijuana", "America/Hermosillo", "America/Mazatlan", "America/Mexico_City", "America/Cancun", "America/Monterrey", "America/Chihuahua"]),
  address: z.string().trim().max(200),
  transfer_phone: z.string().trim().max(20),
});

export async function saveStep1(_: StepState, form: FormData): Promise<StepState> {
  const parsed = step1.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const d = parsed.data;
  const transfer = d.transfer_phone ? normalizePhone(d.transfer_phone) : null;
  if (d.transfer_phone && !transfer) return { error: "El celular no es válido. Escríbelo a 10 dígitos." };
  const supabase = await createClient();
  let m = await current();
  let businessId = m?.business.id;
  if (!m) {
    const { data, error } = await supabase.rpc("create_business", { p_name: d.name, p_vertical: d.vertical, p_timezone: d.timezone });
    if (error || !data) return { error: "No pudimos crear tu negocio. Intenta de nuevo." };
    businessId = data;
  } else if (m.role !== "owner") {
    return { error: "Solo el dueño puede configurar el negocio." };
  }
  const { error } = await supabase
    .from("businesses")
    .update({ name: d.name, vertical: d.vertical, timezone: d.timezone, address: d.address || null, transfer_phone_e164: transfer })
    .eq("id", businessId!);
  if (error) return { error: "No se pudo guardar. Intenta de nuevo." };
  await advance(businessId!, 2);
  invalidateBusinessCache(businessId!);
  m = null;
  redirect("/onboarding?paso=2");
}

export async function addPresetServices(form: FormData) {
  const m = await current();
  if (!m || m.role !== "owner") redirect("/onboarding");
  const names = new Set(form.getAll("preset").map(String));
  const presets = (PRESETS[m.business.vertical] ?? PRESETS.otro!).filter((p) => names.has(p.name));
  const supabase = await createClient();
  const { data: existing } = await supabase.from("services").select("name").eq("business_id", m.business.id);
  const have = new Set((existing ?? []).map((s) => s.name));
  const rows = presets.filter((p) => !have.has(p.name)).map((p) => ({ ...p, business_id: m.business.id }));
  if (rows.length) await supabase.from("services").insert(rows);
  invalidateBusinessCache(m.business.id);
  redirect("/onboarding?paso=2");
}

export async function goToStep(form: FormData) {
  const m = await current();
  if (!m) redirect("/onboarding");
  const step = z.coerce.number().int().min(1).max(5).catch(1).parse(form.get("step"));
  const supabase = await createClient();
  if (step >= 3) {
    const { count } = await supabase.from("services").select("id", { count: "exact", head: true }).eq("business_id", m.business.id);
    if (!count) redirect("/onboarding?paso=2&error=servicios");
  }
  if (step >= 4) {
    const { count } = await supabase.from("staff").select("id", { count: "exact", head: true }).eq("business_id", m.business.id);
    if (!count) redirect("/onboarding?paso=3&error=equipo");
  }
  await advance(m.business.id, step);
  redirect(`/onboarding?paso=${step}`);
}

export async function finishOnboarding(_: StepState, form: FormData): Promise<StepState> {
  const m = await current();
  if (!m || m.role !== "owner") return { error: "Solo el dueño puede terminar la configuración." };
  const env = getServerEnv();
  const db = createAdminClient();
  const rawPhone = String(form.get("twilio_number") ?? "").trim();
  const phone = rawPhone ? normalizePhone(rawPhone) : null;
  if (rawPhone && !phone) return { error: "El número de Twilio no es válido (incluye lada de país, p. ej. +1 619…)." };

  if (env.ELEVENLABS_API_KEY && env.ELEVENLABS_TOOL_IDS) {
    try {
      const port = createElevenLabsPort();
      await provisionAgent(db, port, m.business.id);
      if (phone) await assignPhoneNumber(db, port, m.business.id, phone);
    } catch (err) {
      console.error("[onboarding] provisión", err);
      return { error: "No pudimos crear tu agente en ElevenLabs. Revisa la configuración e intenta de nuevo." };
    }
  }
  await advance(m.business.id, 5);
  invalidateBusinessCache(m.business.id);
  redirect("/dashboard?bienvenida=1");
}
