"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireBusiness } from "@/lib/auth";
import { createBooking } from "@/lib/booking";
import { invalidateBusinessCache } from "@/lib/business-data";
import { notify } from "@/lib/notify";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { formatLocalTime, parseFlexibleDateTime } from "@/lib/time";

const statusSchema = z.object({ id: z.uuid(), status: z.enum(["confirmed", "completed", "no_show", "cancelled", "booked"]) });

export async function setAppointmentStatus(form: FormData) {
  const { business } = await requireBusiness();
  const parsed = statusSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return;
  const supabase = await createClient();
  const { data } = await supabase
    .from("appointments")
    .update({ status: parsed.data.status, cancel_reason: parsed.data.status === "cancelled" ? "Cancelada desde el panel" : null })
    .eq("business_id", business.id)
    .eq("id", parsed.data.id)
    .select("customer_id, starts_at")
    .single();
  if (data && parsed.data.status === "completed") {
    const db = createAdminClient();
    const { data: c } = await db.from("customers").select("visits").eq("id", data.customer_id).single();
    await db.from("customers").update({ visits: (c?.visits ?? 0) + 1, last_visit_at: data.starts_at }).eq("id", data.customer_id);
  }
  if (parsed.data.status === "cancelled") await notify.bookingCancelled({ businessId: business.id, appointmentId: parsed.data.id });
  revalidatePath("/agenda");
}

export type NewAppointmentState = { error?: string; ok?: string } | undefined;

const newSchema = z.object({
  service_id: z.uuid({ error: "Elige un servicio." }),
  staff_id: z.uuid({ error: "Elige a alguien del equipo." }),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Elige una fecha."),
  time: z.string().regex(/^\d{2}:\d{2}$/, "Elige una hora."),
  customer_name: z.string().trim().min(1, "Escribe el nombre del cliente.").max(80),
  customer_phone: z.string().trim().min(8, "Escribe el teléfono a 10 dígitos.").max(20),
});

const REASONS: Record<string, string> = {
  slot_taken: "Ese horario ya está ocupado.",
  outside_hours: "Ese horario está fuera del horario de trabajo o no cae en múltiplos de 15 minutos.",
  invalid_staff: "Esa persona no hace ese servicio.",
  invalid_service: "Ese servicio no existe.",
  invalid_phone: "El teléfono no es válido. Escríbelo a 10 dígitos.",
};

export async function createPanelAppointment(_: NewAppointmentState, form: FormData): Promise<NewAppointmentState> {
  const { business } = await requireBusiness();
  const parsed = newSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const d = parsed.data;
  const start = parseFlexibleDateTime(`${d.date}T${d.time}`, business.timezone);
  if (!start) return { error: "Fecha u hora inválida." };
  const db = createAdminClient();
  invalidateBusinessCache(business.id);
  const r = await createBooking(db, business.id, {
    serviceId: d.service_id,
    staffId: d.staff_id,
    start,
    customerName: d.customer_name,
    customerPhone: d.customer_phone,
    source: "panel",
  });
  if (!r.ok) {
    const alt = r.alternatives.slice(0, 3).map((s) => `${formatLocalTime(s.start, business.timezone)} con ${s.staffName}`).join(", ");
    return { error: `${REASONS[r.reason]}${alt ? ` Libres: ${alt}.` : ""}` };
  }
  await notify.bookingCreated({ businessId: business.id, appointmentId: r.appointmentId });
  revalidatePath("/agenda");
  return { ok: `Cita creada: ${r.service.name} con ${r.staffName} a las ${formatLocalTime(r.start, business.timezone)}.` };
}
