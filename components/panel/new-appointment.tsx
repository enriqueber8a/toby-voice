"use client";

import { useActionState } from "react";
import { createPanelAppointment } from "@/app/(panel)/agenda/actions";
import { Button } from "@/components/ui/button";

type Option = { id: string; name: string };

export function NewAppointmentForm({ services, staff, date }: { services: Option[]; staff: Option[]; date: string }) {
  const [state, action, pending] = useActionState(createPanelAppointment, undefined);
  const field = "h-11 w-full rounded-full border border-line bg-surface px-4 text-sm";
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <label className="grid gap-1 text-sm font-semibold">Cliente<input name="customer_name" required className={field} autoComplete="off" /></label>
      <label className="grid gap-1 text-sm font-semibold">Teléfono<input name="customer_phone" required inputMode="tel" className={field} placeholder="664 123 4567" /></label>
      <label className="grid gap-1 text-sm font-semibold">Servicio
        <select name="service_id" required className={field} defaultValue="">
          <option value="" disabled>Elige…</option>
          {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-sm font-semibold">Con
        <select name="staff_id" required className={field} defaultValue="">
          <option value="" disabled>Elige…</option>
          {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-sm font-semibold">Fecha<input type="date" name="date" defaultValue={date} required className={field} /></label>
      <label className="grid gap-1 text-sm font-semibold">Hora<input type="time" name="time" step={900} required className={field} /></label>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-3">
        <Button type="submit" disabled={pending} className="h-11 rounded-full px-6 font-bold">{pending ? "Guardando…" : "Agendar"}</Button>
        {state?.error && <p role="alert" className="text-sm font-semibold" style={{ color: "var(--chip-transfer-fg)" }}>{state.error}</p>}
        {state?.ok && <p role="status" className="text-sm font-semibold" style={{ color: "var(--chip-booked-fg)" }}>{state.ok}</p>}
      </div>
    </form>
  );
}
