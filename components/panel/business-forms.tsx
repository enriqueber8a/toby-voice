"use client";

import { useActionState, type ReactNode } from "react";
import { addClosure, saveBusinessHours, saveService, saveStaff, type FormState } from "@/app/(panel)/negocio/actions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const WEEKDAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const ORDER = [1, 2, 3, 4, 5, 6, 0];
export const field = "h-11 w-full min-w-0 rounded-full border border-line bg-surface px-4 text-sm";

function Feedback({ state }: { state: FormState }) {
  if (state?.error) return <p role="alert" className="text-sm font-semibold" style={{ color: "var(--chip-transfer-fg)" }}>{state.error}</p>;
  if (state?.ok) return <p role="status" className="text-sm font-semibold" style={{ color: "var(--chip-booked-fg)" }}>{state.ok}</p>;
  return null;
}

function ActionForm({
  action,
  children,
  submit = "Guardar",
  className,
}: {
  action: (s: FormState, f: FormData) => Promise<FormState>;
  children: ReactNode;
  submit?: string;
  className?: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} className={cn("grid gap-3", className)}>
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending} className="h-11 rounded-full px-6 font-bold">{pending ? "Guardando…" : submit}</Button>
        <Feedback state={state} />
      </div>
    </form>
  );
}

export type ServiceValue = {
  id: string;
  name: string;
  duration_min: number;
  price_mxn: number | null;
  buffer_min: number;
  aliases: string[];
  active: boolean;
};

export function ServiceForm({ service }: { service?: ServiceValue }) {
  return (
    <ActionForm action={saveService} submit={service ? "Guardar" : "Agregar servicio"} className="sm:grid-cols-[2fr_1fr_1fr_1fr]">
      <input type="hidden" name="id" value={service?.id ?? ""} />
      <label className="grid gap-1 text-sm font-semibold">Servicio<input name="name" required defaultValue={service?.name} className={field} placeholder="Corte de caballero" /></label>
      <label className="grid gap-1 text-sm font-semibold">Minutos<input name="duration_min" type="number" min={5} max={480} step={5} required defaultValue={service?.duration_min ?? 30} className={field} /></label>
      <label className="grid gap-1 text-sm font-semibold">Precio (MXN)<input name="price_mxn" type="number" min={0} step={10} defaultValue={service?.price_mxn ?? ""} className={field} /></label>
      <label className="grid gap-1 text-sm font-semibold">Margen (min)<input name="buffer_min" type="number" min={0} max={120} step={5} defaultValue={service?.buffer_min ?? 5} className={field} /></label>
      <label className="grid gap-1 text-sm font-semibold sm:col-span-3">
        Otras formas de pedirlo <span className="font-normal text-ink-3">(separadas por coma; así Toby entiende “fade”, “degradado”…)</span>
        <input name="aliases" defaultValue={service?.aliases.join(", ")} className={field} placeholder="fade, degradado, desvanecido" />
      </label>
      <label className="flex items-center gap-2 self-end pb-3 text-sm font-semibold">
        <input type="checkbox" name="active" defaultChecked={service?.active ?? true} className="size-4 accent-[var(--bottle)]" /> Activo
      </label>
    </ActionForm>
  );
}

type Hours = { weekday: number; opens: string | null; closes: string | null; closed?: boolean };

function hhmm(t: string | null | undefined, fallback: string) {
  return t ? t.slice(0, 5) : fallback;
}

export function BusinessHoursForm({ hours }: { hours: Hours[] }) {
  return (
    <ActionForm action={saveBusinessHours} submit="Guardar horario">
      <div className="grid gap-2">
        {ORDER.map((d) => {
          const row = hours.find((h) => h.weekday === d);
          const closed = row ? !!row.closed || !row.opens : d === 0;
          return (
            <fieldset key={d} className="grid grid-cols-2 items-center gap-2 sm:grid-cols-[110px_1fr_1fr_auto]">
              <legend className="sr-only">{WEEKDAYS[d]}</legend>
              <span className="text-sm font-bold">{WEEKDAYS[d]}</span>
              <input aria-label={`${WEEKDAYS[d]} abre`} type="time" name={`w${d}_opens`} defaultValue={hhmm(row?.opens, "10:00")} className={field} />
              <input aria-label={`${WEEKDAYS[d]} cierra`} type="time" name={`w${d}_closes`} defaultValue={hhmm(row?.closes, "20:00")} className={field} />
              <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" name={`w${d}_closed`} defaultChecked={closed} className="size-4 accent-[var(--bottle)]" /> Cerrado</label>
            </fieldset>
          );
        })}
      </div>
    </ActionForm>
  );
}

export type StaffValue = { id: string; name: string; active: boolean; serviceIds: string[]; hours: Hours[]; googleCalendarId?: string | null };

export function StaffForm({
  staff,
  services,
  calendars = [],
}: {
  staff?: StaffValue;
  services: { id: string; name: string }[];
  calendars?: { id: string; name: string }[];
}) {
  const own = (staff?.hours.length ?? 0) > 0;
  return (
    <ActionForm action={saveStaff} submit={staff ? "Guardar" : "Agregar al equipo"}>
      <input type="hidden" name="id" value={staff?.id ?? ""} />
      <div className="grid gap-3 sm:grid-cols-[2fr_auto]">
        <label className="grid gap-1 text-sm font-semibold">Nombre<input name="name" required defaultValue={staff?.name} className={field} placeholder="Chuy" /></label>
        {staff && (
          <label className="flex items-center gap-2 self-end pb-3 text-sm font-semibold">
            <input type="checkbox" name="active" defaultChecked={staff.active} className="size-4 accent-[var(--bottle)]" /> Activo
          </label>
        )}
      </div>
      {calendars.length > 0 && (
        <label className="grid gap-1 text-sm font-semibold">
          Google Calendar
          <select name="google_calendar_id" defaultValue={staff?.googleCalendarId ?? ""} className={field}>
            <option value="">Sin sincronizar</option>
            {calendars.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      )}
      {services.length > 0 && (
        <fieldset className="grid gap-2">
          <input type="hidden" name="services_present" value="1" />
          <legend className="mb-1 text-sm font-semibold">Servicios que hace</legend>
          <div className="flex flex-wrap gap-2">
            {services.map((s) => (
              <label key={s.id} className="flex items-center gap-2 rounded-full border border-line px-3 py-1.5 text-sm has-checked:border-aqua-ink has-checked:bg-aqua/20">
                <input type="checkbox" name="service_ids" value={s.id} defaultChecked={staff ? staff.serviceIds.includes(s.id) : true} className="size-4 accent-[var(--bottle)]" />
                {s.name}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <details open={own} className="rounded-2xl bg-muted/50 p-3">
        <summary className="cursor-pointer text-sm font-semibold">Horario propio <span className="font-normal text-ink-3">(si no, usa el del negocio)</span></summary>
        <input type="hidden" name="hours_present" value="1" />
        <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" name="own_hours" defaultChecked={own} className="size-4 accent-[var(--bottle)]" /> Usar este horario</label>
        <div className="mt-2 grid gap-2">
          {ORDER.map((d) => {
            const row = staff?.hours.find((h) => h.weekday === d);
            return (
              <div key={d} className="grid grid-cols-2 items-center gap-2 sm:grid-cols-[100px_1fr_1fr_auto]">
                <span className="text-sm font-bold">{WEEKDAYS[d]}</span>
                <input aria-label={`${WEEKDAYS[d]} entra`} type="time" name={`w${d}_opens`} defaultValue={hhmm(row?.opens, "10:00")} className={field} />
                <input aria-label={`${WEEKDAYS[d]} sale`} type="time" name={`w${d}_closes`} defaultValue={hhmm(row?.closes, "20:00")} className={field} />
                <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" name={`w${d}_off`} defaultChecked={own ? !row : d === 0} className="size-4 accent-[var(--bottle)]" /> Descansa</label>
              </div>
            );
          })}
        </div>
      </details>
    </ActionForm>
  );
}

export function ClosureForm() {
  return (
    <ActionForm action={addClosure} submit="Agregar día cerrado" className="sm:grid-cols-[1fr_2fr]">
      <label className="grid gap-1 text-sm font-semibold">Fecha<input type="date" name="date" required className={field} /></label>
      <label className="grid gap-1 text-sm font-semibold">Motivo<input name="reason" className={field} placeholder="Navidad, vacaciones…" /></label>
    </ActionForm>
  );
}
