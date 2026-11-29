"use client";

import { useActionState } from "react";
import { finishOnboarding, saveStep1, type StepState } from "@/app/onboarding/actions";
import { field } from "@/components/panel/business-forms";
import { Button } from "@/components/ui/button";

function Err({ state }: { state: StepState }) {
  return state?.error ? <p role="alert" className="text-sm font-semibold" style={{ color: "var(--chip-transfer-fg)" }}>{state.error}</p> : null;
}

const TIMEZONES = [
  ["America/Tijuana", "Tijuana / Baja California"],
  ["America/Hermosillo", "Sonora"],
  ["America/Mazatlan", "Sinaloa / BCS / Nayarit"],
  ["America/Chihuahua", "Chihuahua"],
  ["America/Monterrey", "Monterrey"],
  ["America/Mexico_City", "Centro (CDMX, Guadalajara)"],
  ["America/Cancun", "Quintana Roo"],
] as const;

export function Step1Form({ values }: { values: { name: string; vertical: string; timezone: string; address: string; transferPhone: string } }) {
  const [state, action, pending] = useActionState(saveStep1, undefined);
  return (
    <form action={action} className="grid gap-4">
      <label className="grid gap-1 text-sm font-semibold">Nombre del negocio<input name="name" required defaultValue={values.name} className={field} placeholder="Barbería Don Chuy" /></label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-semibold">Giro
          <select name="vertical" defaultValue={values.vertical} className={field}>
            <option value="barberia">Barbería</option>
            <option value="peluqueria">Peluquería / estética</option>
            <option value="spa">Spa / uñas</option>
            <option value="consultorio">Consultorio</option>
            <option value="otro">Otro</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm font-semibold">Zona horaria
          <select name="timezone" defaultValue={values.timezone} className={field}>
            {TIMEZONES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
      </div>
      <label className="grid gap-1 text-sm font-semibold">Dirección<input name="address" defaultValue={values.address} className={field} placeholder="Calle, número, colonia, ciudad" /></label>
      <label className="grid gap-1 text-sm font-semibold">
        Tu celular <span className="font-normal text-ink-3">(Toby te transfiere aquí cuando alguien pide hablar con una persona)</span>
        <input name="transfer_phone" inputMode="tel" defaultValue={values.transferPhone} className={field} placeholder="664 123 4567" />
      </label>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending} className="h-12 rounded-full px-8 text-base font-bold">{pending ? "Guardando…" : "Continuar"}</Button>
        <Err state={state} />
      </div>
    </form>
  );
}

export function FinishForm({ hasPhone, canProvision }: { hasPhone: boolean; canProvision: boolean }) {
  const [state, action, pending] = useActionState(finishOnboarding, undefined);
  return (
    <form action={action} className="grid gap-4">
      {!hasPhone && canProvision && (
        <label className="grid gap-1 text-sm font-semibold">
          Número de Twilio de tu negocio <span className="font-normal text-ink-3">(opcional ahora; compra uno en Twilio y pégalo aquí)</span>
          <input name="twilio_number" inputMode="tel" className={field} placeholder="+1 619 555 0100" />
        </label>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending} className="h-12 rounded-full bg-signal-ink px-8 text-base font-bold text-white hover:bg-signal/90">
          {pending ? "Preparando a Toby…" : "Terminar y ver mi panel"}
        </Button>
        <Err state={state} />
      </div>
    </form>
  );
}
