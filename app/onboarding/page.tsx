import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import { signOut } from "@/app/(auth)/actions";
import { Logo } from "@/components/brand/logo";
import { AgentForm } from "@/components/panel/agent-forms";
import { BusinessHoursForm, ServiceForm, StaffForm } from "@/components/panel/business-forms";
import { FinishForm, Step1Form } from "@/components/panel/onboarding-forms";
import { Notice } from "@/components/panel/ui";
import { getActiveMembership, requireUser } from "@/lib/auth";
import { defaultGreeting } from "@/lib/elevenlabs/dynamic-variables";
import { getServerEnv } from "@/lib/env.server";
import { DEACTIVATE_ALL, FORWARDING_NOTES, forwardingSteps } from "@/lib/forwarding";
import { fmtMoney, fmtPhone } from "@/lib/format";
import { PRESETS } from "@/lib/presets";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { addPresetServices, goToStep } from "./actions";

export const metadata: Metadata = { title: "Configura a Toby" };

const STEPS = ["Tu negocio", "Servicios", "Equipo y horarios", "Voz y saludo", "Número y prueba"];

function Next({ step, label = "Continuar" }: { step: number; label?: string }) {
  return (
    <form action={goToStep}>
      <input type="hidden" name="step" value={step} />
      <button className="h-12 rounded-full bg-bottle px-8 text-base font-bold text-white">{label}</button>
    </form>
  );
}

export default async function OnboardingPage({ searchParams }: PageProps<"/onboarding">) {
  const user = await requireUser();
  const m = await getActiveMembership();
  const sp = await searchParams;
  const reached = m ? Math.max(1, m.business.onboarding_step) : 1;
  const requested = Number(sp.paso) || reached;
  const step = Math.min(Math.max(1, requested), m ? Math.max(reached, 1) : 1);
  const b = m?.business;
  const supabase = await createClient();

  const [services, staff, hours] = b
    ? await Promise.all([
        supabase.from("services").select("*").eq("business_id", b.id).order("created_at"),
        supabase.from("staff").select("id, name").eq("business_id", b.id).order("created_at"),
        supabase.from("business_hours").select("weekday, opens, closes, closed").eq("business_id", b.id),
      ])
    : [{ data: [] }, { data: [] }, { data: [] }];
  const env = getServerEnv();
  const canProvision = !!env.ELEVENLABS_API_KEY && !!env.ELEVENLABS_TOOL_IDS;

  return (
    <div className="min-h-dvh">
      <header className="flex items-center justify-between px-5 py-4 sm:px-8">
        <Logo />
        <form action={signOut}><button className="text-sm font-semibold text-ink-3 hover:text-ink">Salir</button></form>
      </header>
      <div className="mx-auto max-w-3xl px-5 pb-16 sm:px-8">
        <ol className="mb-10 grid grid-cols-5 gap-2" aria-label="Pasos">
          {STEPS.map((label, i) => {
            const n = i + 1;
            const done = n < reached || (n < step);
            const active = n === step;
            const reachable = m && n <= reached;
            const inner = (
              <>
                <span className={cn("grid size-8 place-items-center rounded-full text-sm font-bold", active ? "bg-signal-ink text-white" : done ? "bg-bottle text-white" : "bg-muted text-ink-3")}>
                  {done && !active ? <Check className="size-4" /> : n}
                </span>
                <span className={cn("hidden text-xs font-semibold sm:block", active ? "text-ink" : "text-ink-3")}>{label}</span>
              </>
            );
            return (
              <li key={label} aria-current={active ? "step" : undefined}>
                {reachable ? <Link href={`/onboarding?paso=${n}`} className="flex flex-col items-center gap-1.5 text-center">{inner}</Link> : <div className="flex flex-col items-center gap-1.5 text-center">{inner}</div>}
              </li>
            );
          })}
        </ol>

        <p className="text-sm font-bold text-aqua-ink">Paso {step} de 5</p>
        <h1 className="sign mt-1 mb-6 text-4xl text-bottle sm:text-5xl">{STEPS[step - 1]}</h1>

        <div className="rounded-[28px] border border-line bg-surface p-5 sm:p-8">
          {step === 1 && (
            <Step1Form
              values={{
                name: b?.name ?? "",
                vertical: b?.vertical ?? "barberia",
                timezone: b?.timezone ?? "America/Tijuana",
                address: b?.address ?? "",
                transferPhone: b?.transfer_phone_e164 ?? "",
              }}
            />
          )}

          {step === 2 && b && (
            <div className="grid gap-6">
              {sp.error === "servicios" && <Notice tone="warn">Agrega al menos un servicio para continuar.</Notice>}
              {(services.data ?? []).length === 0 && (
                <form action={addPresetServices} className="rounded-2xl bg-accent p-4">
                  <p className="mb-3 font-bold">Empieza con estos y ajusta precios después:</p>
                  <div className="flex flex-wrap gap-2">
                    {(PRESETS[b.vertical] ?? PRESETS.otro!).map((p) => (
                      <label key={p.name} className="flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-2 text-sm has-checked:border-aqua-ink">
                        <input type="checkbox" name="preset" value={p.name} defaultChecked className="size-4 accent-[var(--bottle)]" />
                        {p.name} · {p.duration_min} min · {fmtMoney(p.price_mxn)}
                      </label>
                    ))}
                  </div>
                  <button className="mt-4 h-11 rounded-full bg-bottle px-6 text-sm font-bold text-white">Agregar seleccionados</button>
                </form>
              )}
              <ul className="divide-y divide-line">
                {(services.data ?? []).map((s) => (
                  <li key={s.id} className="flex justify-between py-2 text-sm"><b>{s.name}</b><span className="text-ink-2">{s.duration_min} min · {fmtMoney(s.price_mxn === null ? null : Number(s.price_mxn))}</span></li>
                ))}
              </ul>
              <div><p className="mb-3 text-sm font-bold">Agregar otro servicio</p><ServiceForm /></div>
              <Next step={3} />
            </div>
          )}

          {step === 3 && b && (
            <div className="grid gap-8">
              {sp.error === "equipo" && <Notice tone="warn">Agrega al menos a una persona del equipo.</Notice>}
              <section>
                <h2 className="mb-3 text-lg font-extrabold">¿Quién atiende?</h2>
                <ul className="mb-4 flex flex-wrap gap-2">
                  {(staff.data ?? []).map((s) => <li key={s.id} className="rounded-full bg-aqua/25 px-3 py-1.5 text-sm font-bold">{s.name}</li>)}
                </ul>
                <StaffForm services={(services.data ?? []).map((s) => ({ id: s.id, name: s.name }))} />
              </section>
              <section>
                <h2 className="mb-3 text-lg font-extrabold">Horario del negocio</h2>
                <BusinessHoursForm hours={hours.data ?? []} />
              </section>
              <Next step={4} />
            </div>
          )}

          {step === 4 && b && (
            <div className="grid gap-6">
              <AgentForm
                voices={[]}
                values={{
                  greeting: b.greeting ?? "", tone: b.tone, policies: b.policies ?? "", transferPhone: b.transfer_phone_e164 ?? "",
                  voiceId: b.voice_id ?? "", address: b.address ?? "", recordingNotice: b.recording_notice,
                  audioRetentionDays: b.audio_retention_days, defaultGreeting: defaultGreeting(b.name),
                }}
              />
              <Next step={5} />
            </div>
          )}

          {step === 5 && b && (
            <div className="grid gap-6">
              {b.phone_e164 ? (
                <>
                  <p>El número de Toby para <b>{b.name}</b> es <b className="text-2xl">{fmtPhone(b.phone_e164)}</b>.</p>
                  <div>
                    <h2 className="mb-2 text-lg font-extrabold">Desvía tu número actual a Toby</h2>
                    <ul className="grid gap-2">
                      {forwardingSteps(b.phone_e164).map((f) => (
                        <li key={f.mode} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-muted/60 px-4 py-3">
                          <span className="text-sm font-semibold">{f.label}</span>
                          <code className="rounded-full bg-surface px-3 py-1 font-mono text-sm font-bold">{f.activate}</code>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-2 text-xs text-ink-3">Para quitar todos los desvíos marca <code>{DEACTIVATE_ALL}</code>.</p>
                    <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-ink-2">{FORWARDING_NOTES.map((n) => <li key={n}>{n}</li>)}</ul>
                  </div>
                  <Notice>Llamada de prueba: marca a {fmtPhone(b.phone_e164)} desde otro celular y pide una cita.</Notice>
                </>
              ) : (
                <Notice tone={canProvision ? "info" : "warn"}>
                  {canProvision
                    ? "Al terminar crearemos tu agente. Si ya compraste un número en Twilio, pégalo abajo; si no, podrás probar a Toby desde el navegador."
                    : "Toby quedará listo en tu panel. Para contestar llamadas falta conectar ElevenLabs y un número de Twilio (lo hace el equipo de Toby; ver agents/README.md)."}
                </Notice>
              )}
              <FinishForm hasPhone={!!b.phone_e164} canProvision={canProvision} />
            </div>
          )}
        </div>
        <p className="mt-6 text-center text-xs text-ink-3">Sesión: {user.email}</p>
      </div>
    </div>
  );
}
