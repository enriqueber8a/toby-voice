"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireBusiness } from "@/lib/auth";
import { invalidateBusinessCache } from "@/lib/business-data";
import { createElevenLabsPort, provisionAgent } from "@/lib/elevenlabs/client";
import { getServerEnv } from "@/lib/env.server";
import { normalizePhone } from "@/lib/phone";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type AgentState = { error?: string; ok?: string } | undefined;

const schema = z.object({
  greeting: z.string().trim().max(300),
  tone: z.enum(["cálido", "formal", "casual"]),
  policies: z.string().trim().max(2000),
  transfer_phone: z.string().trim().max(20),
  voice_id: z.string().trim().max(64),
  address: z.string().trim().max(200),
  recording_notice: z.string().optional().transform((v) => v === "on"),
  audio_retention_days: z.coerce.number().int().min(0).max(365),
});

/** Si hay API key, sincroniza el agente en ElevenLabs (voz y transferencia viven allá). */
async function syncAgent(businessId: string): Promise<string | null> {
  const env = getServerEnv();
  if (!env.ELEVENLABS_API_KEY || !env.ELEVENLABS_TOOL_IDS) return null;
  try {
    await provisionAgent(createAdminClient(), createElevenLabsPort(), businessId);
    return null;
  } catch (err) {
    console.error("[agente] provisión", err);
    return "Se guardó, pero no pudimos actualizar el agente en ElevenLabs. Intenta de nuevo en un momento.";
  }
}

export async function saveAgent(_: AgentState, form: FormData): Promise<AgentState> {
  const { business } = await requireBusiness({ owner: true, allowOnboarding: true });
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const d = parsed.data;
  const transfer = d.transfer_phone ? normalizePhone(d.transfer_phone) : null;
  if (d.transfer_phone && !transfer) return { error: "El número de transferencia no es válido. Escríbelo a 10 dígitos." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("businesses")
    .update({
      greeting: d.greeting || null,
      tone: d.tone,
      policies: d.policies || null,
      transfer_phone_e164: transfer,
      voice_id: d.voice_id || null,
      address: d.address || null,
      recording_notice: d.recording_notice,
      audio_retention_days: d.audio_retention_days,
    })
    .eq("id", business.id);
  if (error) return { error: "No se pudo guardar. Intenta de nuevo." };
  invalidateBusinessCache(business.id);
  const warn = await syncAgent(business.id);
  revalidatePath("/agente");
  return warn ? { error: warn } : { ok: "Listo. Toby usará esto desde la próxima llamada." };
}

const faqSchema = z.object({
  question: z.string().trim().min(3, "Escribe la pregunta.").max(200),
  answer: z.string().trim().min(2, "Escribe la respuesta.").max(1000),
});

export async function addFaq(_: AgentState, form: FormData): Promise<AgentState> {
  const { business } = await requireBusiness({ owner: true, allowOnboarding: true });
  const parsed = faqSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const supabase = await createClient();
  const { error } = await supabase.from("faq").insert({ business_id: business.id, ...parsed.data });
  if (error) return { error: "No se pudo guardar la pregunta." };
  invalidateBusinessCache(business.id);
  revalidatePath("/agente");
  return { ok: "Pregunta agregada." };
}

export async function deleteFaq(form: FormData) {
  const { business } = await requireBusiness({ owner: true });
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) return;
  const supabase = await createClient();
  await supabase.from("faq").delete().eq("business_id", business.id).eq("id", id.data);
  invalidateBusinessCache(business.id);
  revalidatePath("/agente");
}
