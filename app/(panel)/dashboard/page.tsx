import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import { VoiceWave } from "@/components/brand/voice-wave";
import { OutcomeChip } from "@/components/panel/outcome-chip";
import { Empty, Notice, PageHeader, Panel, Stat } from "@/components/panel/ui";
import { requireBusiness } from "@/lib/auth";
import { fmtDuration, fmtMoney, fmtPhone, fmtTime, relativeFrom } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { addDays, toLocalDate, zonedToUtc } from "@/lib/time";

export const metadata: Metadata = { title: "Inicio" };

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const { business } = await requireBusiness();
  const sp = await searchParams;
  const tz = business.timezone;
  const now = new Date();
  const today = toLocalDate(now, tz);
  const dayStart = zonedToUtc(today, 0, tz).toISOString();
  const dayEnd = zonedToUtc(addDays(today, 1), 0, tz).toISOString();
  const monthStart = zonedToUtc(`${today.slice(0, 8)}01`, 0, tz).toISOString();
  const supabase = await createClient();

  const [callsToday, aiBookings, monthCalls, recent, pendingMsgs, todayAppts] = await Promise.all([
    supabase.from("calls").select("id", { count: "exact", head: true }).eq("business_id", business.id).gte("started_at", dayStart).lt("started_at", dayEnd),
    supabase.from("appointments").select("id, services(price_mxn)").eq("business_id", business.id).eq("source", "ai_call").gte("created_at", dayStart).lt("created_at", dayEnd).neq("status", "cancelled"),
    supabase.from("calls").select("duration_s").eq("business_id", business.id).gte("started_at", monthStart),
    supabase.from("calls").select("id, caller_e164, started_at, duration_s, outcome, summary, customers(name)").eq("business_id", business.id).order("started_at", { ascending: false, nullsFirst: false }).limit(6),
    supabase.from("messages_taken").select("id, caller_name, caller_e164, body, created_at").eq("business_id", business.id).eq("handled", false).order("created_at", { ascending: false }).limit(4),
    supabase.from("appointments").select("id, starts_at, source, status, customers(name), services(name), staff(name)").eq("business_id", business.id).gte("starts_at", dayStart).lt("starts_at", dayEnd).in("status", ["booked", "confirmed", "completed"]).order("starts_at"),
  ]);

  const revenue = (aiBookings.data ?? []).reduce((sum, a) => sum + Number(a.services?.price_mxn ?? 0), 0);
  const minutes = Math.round((monthCalls.data ?? []).reduce((s, c) => s + (c.duration_s ?? 0), 0) / 60);
  const limit = business.monthly_minutes_limit;
  const pct = limit ? Math.min(100, Math.round((minutes / limit) * 100)) : 0;
  const hello = new Intl.DateTimeFormat("es-MX", { timeZone: tz, weekday: "long", day: "numeric", month: "long" }).format(now);

  return (
    <>
      {sp.aviso === "solo-dueno" && <div className="mb-6"><Notice tone="warn">Esa sección es solo para el dueño del negocio.</Notice></div>}
      <PageHeader
        title="Hoy"
        description={<span className="first-letter:uppercase inline-block">{hello}</span>}
        actions={
          <Link href="/agente#probar" className="inline-flex h-11 items-center gap-2 rounded-full bg-signal-ink px-5 font-bold text-white">
            <VoiceWave bars={4} className="h-4" /> Probar a Toby
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Llamadas hoy" value={callsToday.count ?? 0} accent hint="Toby contestó todas" />
        <Stat label="Citas agendadas por Toby" value={aiBookings.data?.length ?? 0} />
        <Stat label="Ingresos estimados" value={fmtMoney(revenue)} hint="de citas de hoy por Toby" />
        <Link href="/uso" className="rounded-[20px] border border-line bg-surface p-5 hover:border-aqua-ink">
          <p className="text-sm font-semibold text-ink-3">Minutos este mes</p>
          <p className="sign mt-2 text-4xl tabular-nums">{minutes}<span className="text-lg text-ink-3"> / {limit}</span></p>
          <div className="mt-3 h-2 rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Minutos usados">
            <div className="h-2 rounded-full" style={{ width: `${pct}%`, background: pct > 85 ? "var(--signal)" : "var(--aqua-ink)" }} />
          </div>
          {pct >= 100 && <p className="mt-2 text-xs font-bold" style={{ color: "var(--chip-transfer-fg)" }}>Límite alcanzado: Toby solo toma recados.</p>}
        </Link>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Panel title="Últimas llamadas" action={<Link href="/llamadas" className="inline-flex items-center gap-1 text-sm font-bold text-aqua-ink">Ver todas <ArrowRight className="size-4" /></Link>}>
          {recent.data?.length ? (
            <ul className="divide-y divide-line">
              {recent.data.map((c) => (
                <li key={c.id}>
                  <Link href={`/llamadas/${c.id}`} className="-mx-2 flex items-start gap-3 rounded-2xl px-2 py-3 hover:bg-muted/60">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate font-bold">{c.customers?.name ?? fmtPhone(c.caller_e164)}</p>
                        <OutcomeChip outcome={c.outcome} />
                      </div>
                      <p className="mt-0.5 line-clamp-1 text-sm text-ink-2">{c.summary ?? "Llamada en curso o sin resumen."}</p>
                    </div>
                    <div className="text-right text-xs text-ink-3">
                      <p>{c.started_at ? relativeFrom(c.started_at, now) : ""}</p>
                      <p>{fmtDuration(c.duration_s)}</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="Aún no hay llamadas">Cuando Toby conteste, verás aquí cada llamada con su resumen.</Empty>
          )}
        </Panel>

        <div className="flex flex-col gap-6">
          <Panel title="Recados pendientes" action={<Link href="/recados" className="text-sm font-bold text-aqua-ink">Ver</Link>}>
            {pendingMsgs.data?.length ? (
              <ul className="space-y-3">
                {pendingMsgs.data.map((m) => (
                  <li key={m.id} className="rounded-2xl p-3" style={{ background: "var(--chip-message-bg)" }}>
                    <p className="text-sm font-bold" style={{ color: "var(--chip-message-fg)" }}>{m.caller_name ?? "Sin nombre"} · {fmtPhone(m.caller_e164)}</p>
                    <p className="mt-1 line-clamp-2 text-sm text-ink">{m.body}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty title="Sin recados pendientes" />
            )}
          </Panel>

          <Panel title="Citas de hoy" action={<Link href="/agenda" className="text-sm font-bold text-aqua-ink">Agenda</Link>}>
            {todayAppts.data?.length ? (
              <ul className="space-y-2">
                {todayAppts.data.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 text-sm">
                    <span className="w-16 font-bold tabular-nums">{fmtTime(a.starts_at, tz)}</span>
                    <span className="min-w-0 flex-1 truncate">{a.customers?.name ?? "Cliente"} · {a.services?.name}</span>
                    <span className="text-ink-3">{a.staff?.name}</span>
                    {a.source === "ai_call" && <Sparkles className="size-4 text-aqua-ink" aria-label="Agendada por Toby" />}
                  </li>
                ))}
              </ul>
            ) : (
              <Empty title="No hay citas hoy" />
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
