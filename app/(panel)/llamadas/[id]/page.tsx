import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarCheck } from "lucide-react";
import { OutcomeChip } from "@/components/panel/outcome-chip";
import { Panel } from "@/components/panel/ui";
import { requireBusiness } from "@/lib/auth";
import { fmtDateTime, fmtDuration, fmtPhone } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Detalle de llamada" };

type Turn = { role: string; message: string; time_in_call_secs: number | null };
const DATA_LABELS: Record<string, string> = {
  customer_name: "Nombre",
  service_requested: "Servicio pedido",
  appointment_datetime: "Fecha de la cita",
  wants_human: "Pidió una persona",
  complaint: "Queja",
  outcome: "Resultado",
};

function mmss(s: number | null) {
  if (s === null) return "";
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
}

export default async function CallDetail({ params }: PageProps<"/llamadas/[id]">) {
  const { id } = await params;
  const { business } = await requireBusiness();
  const tz = business.timezone;
  const supabase = await createClient();
  const { data: call } = await supabase
    .from("calls")
    .select("*, customers(name, visits), appointments(id, starts_at, status, services(name), staff(name))")
    .eq("business_id", business.id)
    .eq("id", id)
    .maybeSingle();
  if (!call) notFound();

  const transcript = (Array.isArray(call.transcript) ? call.transcript : []) as Turn[];
  const collected = (call.data_collection ?? {}) as Record<string, { value?: unknown }>;
  const evaluation = (call.evaluation ?? {}) as Record<string, { result?: string; rationale?: string }>;
  const appt = call.appointments;

  return (
    <>
      <Link href="/llamadas" className="mb-6 inline-flex items-center gap-1 text-sm font-bold text-aqua-ink"><ArrowLeft className="size-4" /> Llamadas</Link>
      <div className="rounded-[28px] bg-bottle p-6 text-white sm:p-8">
        <div className="flex flex-wrap items-center gap-3">
          <OutcomeChip outcome={call.outcome} />
          <span className="text-sm text-white/70">{call.started_at ? fmtDateTime(call.started_at, tz) : ""} · {fmtDuration(call.duration_s)}</span>
        </div>
        <h1 className="sign mt-4 text-4xl">{call.customers?.name ?? fmtPhone(call.caller_e164)}</h1>
        <p className="mt-1 text-white/70">{fmtPhone(call.caller_e164)}{call.customers?.visits ? ` · ${call.customers.visits} visitas` : " · cliente nuevo"}</p>
        {call.summary && <p className="mt-5 max-w-3xl text-lg leading-relaxed">{call.summary}</p>}
        {call.audio_url && (
          <audio controls src={call.audio_url} className="mt-6 w-full max-w-xl">
            Tu navegador no puede reproducir el audio.
          </audio>
        )}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Panel title="Transcripción">
          {transcript.length ? (
            <ol className="space-y-3">
              {transcript.filter((t) => t.message).map((t, i) => {
                const agent = t.role === "agent";
                return (
                  <li key={i} className={cn("flex", agent ? "justify-start" : "justify-end")}>
                    <div className={cn("max-w-[85%] rounded-[20px] px-4 py-2.5", agent ? "rounded-tl-md bg-accent" : "rounded-tr-md bg-bottle text-white")}>
                      <p className="mb-0.5 text-[11px] font-bold opacity-70">{agent ? "Toby" : "Cliente"} · {mmss(t.time_in_call_secs)}</p>
                      <p className="text-[15px] leading-snug">{t.message}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="text-sm text-ink-3">La transcripción llega unos segundos después de colgar.</p>
          )}
        </Panel>

        <div className="flex flex-col gap-6">
          {appt && (
            <Panel title="Cita vinculada">
              <div className="flex items-start gap-3">
                <CalendarCheck className="mt-0.5 size-5 text-aqua-ink" aria-hidden />
                <div>
                  <p className="font-bold">{appt.services?.name} con {appt.staff?.name}</p>
                  <p className="text-sm text-ink-2">{fmtDateTime(appt.starts_at, tz)} · {appt.status === "cancelled" ? "cancelada" : "activa"}</p>
                  <Link href={`/agenda?fecha=${appt.starts_at.slice(0, 10)}`} className="mt-2 inline-block text-sm font-bold text-aqua-ink">Ver en la agenda</Link>
                </div>
              </div>
            </Panel>
          )}
          <Panel title="Datos extraídos">
            <dl className="divide-y divide-line text-sm">
              {Object.entries(DATA_LABELS).map(([key, label]) => {
                const v = collected[key]?.value;
                const text = v === true ? "Sí" : v === false ? "No" : v ? String(v) : "—";
                return (
                  <div key={key} className="flex justify-between gap-4 py-2">
                    <dt className="text-ink-3">{label}</dt>
                    <dd className="text-right font-semibold">{text}</dd>
                  </div>
                );
              })}
            </dl>
          </Panel>
          {Object.keys(evaluation).length > 0 && (
            <Panel title="Evaluación">
              <ul className="space-y-2 text-sm">
                {Object.entries(evaluation).map(([k, v]) => (
                  <li key={k} className="flex items-start justify-between gap-3">
                    <span className="text-ink-2">{k.replaceAll("_", " ")}</span>
                    <span className="font-bold" style={{ color: v.result === "success" ? "var(--chip-booked-fg)" : "var(--chip-transfer-fg)" }}>
                      {v.result === "success" ? "Bien" : v.result === "failure" ? "Revisar" : "—"}
                    </span>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}
