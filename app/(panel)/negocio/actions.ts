"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireBusiness } from "@/lib/auth";
import { invalidateBusinessCache } from "@/lib/business-data";
import { createClient } from "@/lib/supabase/server";

export type FormState = { error?: string; ok?: string } | undefined;

async function owner() {
  const { business } = await requireBusiness({ owner: true, allowOnboarding: true });
  return { businessId: business.id, supabase: await createClient() };
}

function done(businessId: string, msg: string): FormState {
  invalidateBusinessCache(businessId);
  revalidatePath("/negocio");
  revalidatePath("/onboarding");
  return { ok: msg };
}

const time = z.string().regex(/^\d{2}:\d{2}$/, "Hora inválida.");

// Servicios ------------------------------------------------------------------
const serviceSchema = z.object({
  id: z.uuid().optional().or(z.literal("").transform(() => undefined)),
  name: z.string().trim().min(1, "Escribe el nombre del servicio.").max(80),
  duration_min: z.coerce.number().int().min(5, "La duración mínima es 5 min.").max(480),
  price_mxn: z.union([z.literal("").transform(() => null), z.coerce.number().min(0).max(100000)]),
  buffer_min: z.coerce.number().int().min(0).max(120).default(0),
  aliases: z.string().max(400).default(""),
  active: z.string().optional().transform((v) => v === "on"),
});

export async function saveService(_: FormState, form: FormData): Promise<FormState> {
  const { businessId, supabase } = await owner();
  const parsed = serviceSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const { id, aliases, ...rest } = parsed.data;
  const row = {
    ...rest,
    business_id: businessId,
    aliases: aliases.split(",").map((a) => a.trim().toLowerCase()).filter(Boolean).slice(0, 20),
  };
  const res = id
    ? await supabase.from("services").update(row).eq("business_id", businessId).eq("id", id)
    : await supabase.from("services").insert({ ...row, active: true }).select("id").single();
  if (res.error) return { error: "No se pudo guardar el servicio. Intenta de nuevo." };
  // Un servicio nuevo lo hace todo el equipo por defecto.
  if (!id && "data" in res && res.data) {
    const { data: staff } = await supabase.from("staff").select("id").eq("business_id", businessId);
    if (staff?.length) {
      await supabase.from("staff_services").insert(staff.map((s) => ({ business_id: businessId, staff_id: s.id, service_id: res.data.id })));
    }
  }
  return done(businessId, "Servicio guardado.");
}

export async function deleteService(form: FormData) {
  const { businessId, supabase } = await owner();
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) return;
  // Si tiene citas, se desactiva en lugar de borrar (conserva el historial).
  const { error } = await supabase.from("services").delete().eq("business_id", businessId).eq("id", id.data);
  if (error) await supabase.from("services").update({ active: false }).eq("business_id", businessId).eq("id", id.data);
  done(businessId, "");
}

// Equipo --------------------------------------------------------------------------
const staffSchema = z.object({
  id: z.uuid().optional().or(z.literal("").transform(() => undefined)),
  name: z.string().trim().min(1, "Escribe el nombre.").max(60),
  active: z.string().optional().transform((v) => v === "on"),
  google_calendar_id: z.string().trim().max(200).optional().transform((v) => (v ? v : null)),
});

export async function saveStaff(_: FormState, form: FormData): Promise<FormState> {
  const { businessId, supabase } = await owner();
  const parsed = staffSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const serviceIds = form.getAll("service_ids").map(String).filter((v) => z.uuid().safeParse(v).success);
  const { id, google_calendar_id, ...base } = parsed.data;
  const rest = form.has("google_calendar_id") ? { ...base, google_calendar_id } : base;

  let staffId = id;
  if (id) {
    const { error } = await supabase.from("staff").update(rest).eq("business_id", businessId).eq("id", id);
    if (error) return { error: "No se pudo guardar." };
  } else {
    const { data, error } = await supabase.from("staff").insert({ business_id: businessId, name: rest.name, active: true }).select("id").single();
    if (error || !data) return { error: "No se pudo agregar a la persona." };
    staffId = data.id;
  }

  // Servicios que hace (si no se mandó ninguno en alta: todos).
  let ids = serviceIds;
  if (!id && ids.length === 0) {
    const { data: all } = await supabase.from("services").select("id").eq("business_id", businessId);
    ids = (all ?? []).map((s) => s.id);
  }
  if (form.has("services_present") || !id) {
    await supabase.from("staff_services").delete().eq("business_id", businessId).eq("staff_id", staffId!);
    if (ids.length) await supabase.from("staff_services").insert(ids.map((sid) => ({ business_id: businessId, staff_id: staffId!, service_id: sid })));
  }

  // Horario propio: weekday_N_opens / weekday_N_closes / weekday_N_off
  if (form.has("hours_present")) {
    const rows: { business_id: string; staff_id: string; weekday: number; opens: string; closes: string }[] = [];
    for (let d = 0; d < 7; d++) {
      const off = form.get(`w${d}_off`) === "on";
      const o = time.safeParse(form.get(`w${d}_opens`));
      const c = time.safeParse(form.get(`w${d}_closes`));
      if (!off && o.success && c.success && o.data !== c.data) rows.push({ business_id: businessId, staff_id: staffId!, weekday: d, opens: o.data, closes: c.data });
    }
    await supabase.from("staff_hours").delete().eq("business_id", businessId).eq("staff_id", staffId!);
    if (rows.length && form.get("own_hours") === "on") await supabase.from("staff_hours").insert(rows);
  }
  return done(businessId, "Equipo actualizado.");
}

// Horario del negocio ------------------------------------------------------------
export async function saveBusinessHours(_: FormState, form: FormData): Promise<FormState> {
  const { businessId, supabase } = await owner();
  const rows = [];
  for (let d = 0; d < 7; d++) {
    const closed = form.get(`w${d}_closed`) === "on";
    const o = time.safeParse(form.get(`w${d}_opens`));
    const c = time.safeParse(form.get(`w${d}_closes`));
    if (!closed && (!o.success || !c.success || o.data === c.data)) return { error: "Revisa los horarios: cada día abierto necesita apertura y cierre distintos." };
    rows.push({ business_id: businessId, weekday: d, closed, opens: closed ? null : o.data!, closes: closed ? null : c.data! });
  }
  await supabase.from("business_hours").delete().eq("business_id", businessId);
  const { error } = await supabase.from("business_hours").insert(rows);
  if (error) return { error: "No se pudo guardar el horario." };
  return done(businessId, "Horario guardado.");
}

// Cierres ------------------------------------------------------------------------
const closureSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Elige una fecha."),
  reason: z.string().trim().max(120).optional(),
});

export async function addClosure(_: FormState, form: FormData): Promise<FormState> {
  const { businessId, supabase } = await owner();
  const parsed = closureSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const { error } = await supabase.from("business_closures").upsert({ business_id: businessId, ...parsed.data }, { onConflict: "business_id,date" });
  if (error) return { error: "No se pudo agregar el día." };
  return done(businessId, "Día cerrado agregado.");
}

export async function deleteClosure(form: FormData) {
  const { businessId, supabase } = await owner();
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) return;
  await supabase.from("business_closures").delete().eq("business_id", businessId).eq("id", id.data);
  done(businessId, "");
}

export async function disconnectGoogle() {
  const { businessId, supabase } = await owner();
  await supabase.from("google_connections").delete().eq("business_id", businessId);
  done(businessId, "");
}
