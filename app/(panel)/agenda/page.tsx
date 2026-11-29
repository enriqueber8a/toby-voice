import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import { NewAppointmentForm } from "@/components/panel/new-appointment";
import { Empty, PageHeader, Panel } from "@/components/panel/ui";
import { requireBusiness } from "@/lib/auth";
import { fmtPhone, fmtTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { addDays, localMinutes, parseTime, toLocalDate, weekdayOf, zonedToUtc } from "@/lib/time";
import { cn } from "@/lib/utils";
import { setAppointmentStatus } from "./actions";

export const metadata: Metadata = { title: "Agenda" };

const HOUR_PX = 64;
const STATUS_LABEL: Record<string, string> = { booked: "Agendada", confirmed: "Confirmada", completed: "Atendida", no_show: "No vino", cancelled: "Cancelada" };

export default async function AgendaPage({ searchParams }: PageProps<"/agenda">) {
  const { business } = await requireBusiness();
  const tz = business.timezone;
  const sp = await searchParams;
  const today = toLocalDate(new Date(), tz);
  const date = typeof sp.fecha === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.fecha) ? sp.fecha : today;
  const view = sp.vista === "semana" ? "semana" : "dia";
  const weekStart = addDays(date, -((weekdayOf(date) + 6) % 7)); // lunes
  const from = view === "dia" ? date : weekStart;
  const to = view === "dia" ? addDays(date, 1) : addDays(weekStart, 7);

  const supabase = await createClient();
  const [{ data: staff }, { data: services }, { data: hours }, { data: appts }] = await Promise.all([
    supabase.from("staff").select("id, name").eq("business_id", business.id).eq("active", true).order("name"),
    supabase.from("services").select("id, name").eq("business_id", business.id).eq("active", true).order("name"),
    supabase.from("business_hours").select("weekday, opens, closes, closed").eq("business_id", business.id),
    supabase
      .from("appointments")
      .select("id, starts_at, ends_at, status, source, staff_id, customers(name, phone_e164), services(name)")
      .eq("business_id", business.id)
      .gte("starts_at", zonedToUtc(from, 0, tz).toISOString())
      .lt("starts_at", zonedToUtc(to, 0, tz).toISOString())
      .neq("status", "cancelled")
      .order("starts_at"),
  ]);

  const dayRows = (hours ?? []).filter((h) => h.weekday === weekdayOf(date) && !h.closed && h.opens && h.closes);
  const startMin = Math.min(9 * 60, ...dayRows.map((h) => parseTime(h.opens!)));
  const endMin = Math.max(20 * 60, ...dayRows.map((h) => { const c = parseTime(h.closes!); return c <= parseTime(h.opens!) ? 24 * 60 : c; }));
  const hoursList = Array.from({ length: Math.ceil((endMin - startMin) / 60) }, (_, i) => startMin + i * 60);

  const nav = (d: string, v = view) => `/agenda?fecha=${d}&vista=${v}`;
  const step = view === "dia" ? 1 : 7;
  const title = new Intl.DateTimeFormat("es-MX", { timeZone: "UTC", weekday: view === "dia" ? "long" : undefined, day: "numeric", month: "long" }).format(new Date(`${from}T12:00:00Z`));

  return (
    <>
      <PageHeader title="Agenda" description="Las citas con el distintivo las agendó Toby." />
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Link href={nav(addDays(date, -step))} aria-label="Anterior" className="grid size-10 place-items-center rounded-full border border-line bg-surface"><ChevronLeft className="size-5" /></Link>
        <Link href={nav(today)} className="rounded-full border border-line bg-surface px-4 py-2 text-sm font-bold">Hoy</Link>
        <Link href={nav(addDays(date, step))} aria-label="Siguiente" className="grid size-10 place-items-center rounded-full border border-line bg-surface"><ChevronRight className="size-5" /></Link>
        <p className="ml-2 text-lg font-bold first-letter:uppercase">{view === "semana" ? `Semana del ${title}` : title}</p>
        <div className="ml-auto flex rounded-full border border-line bg-surface p-1">
          {(["dia", "semana"] as const).map((v) => (
            <Link key={v} href={nav(date, v)} className={cn("rounded-full px-4 py-1.5 text-sm font-bold", v === view ? "bg-bottle text-white" : "text-ink-2")}>
              {v === "dia" ? "Día" : "Semana"}
            </Link>
          ))}
        </div>
      </div>

      {view === "dia" ? (
        staff?.length ? (
          <div className="overflow-x-auto rounded-[20px] border border-line bg-surface" tabIndex={0} role="region" aria-label="Agenda del día por persona">
            <div className="grid min-w-[640px]" style={{ gridTemplateColumns: `56px repeat(${staff.length}, minmax(160px, 1fr))` }}>
              <div className="border-b border-line" />
              {staff.map((s) => <div key={s.id} className="border-b border-l border-line px-3 py-3 text-sm font-extrabold">{s.name}</div>)}
              <div className="relative" style={{ height: hoursList.length * HOUR_PX }}>
                {hoursList.map((m, i) => (
                  <span key={m} className="absolute right-2 -translate-y-2 text-[11px] text-ink-3 tabular-nums" style={{ top: i * HOUR_PX }}>{String(Math.floor(m / 60) % 24).padStart(2, "0")}:00</span>
                ))}
              </div>
              {staff.map((s) => (
                <div key={s.id} className="relative border-l border-line" style={{ height: hoursList.length * HOUR_PX }}>
                  {hoursList.map((m, i) => <div key={m} className="absolute inset-x-0 border-t border-line/70" style={{ top: i * HOUR_PX }} />)}
                  {(appts ?? []).filter((a) => a.staff_id === s.id).map((a) => {
                    const top = ((localMinutes(new Date(a.starts_at), tz) - startMin) / 60) * HOUR_PX;
                    const h = Math.max(28, ((new Date(a.ends_at).getTime() - new Date(a.starts_at).getTime()) / 3_600_000) * HOUR_PX - 4);
                    const ai = a.source === "ai_call";
                    return (
                      <details key={a.id} className="group absolute inset-x-1.5" style={{ top: top + 2 }}>
                        <summary
                          className={cn("cursor-pointer list-none overflow-hidden rounded-xl px-2.5 py-1.5 text-xs", ai ? "bg-aqua/30 ring-1 ring-aqua-ink/30" : "bg-secondary", a.status === "completed" && "opacity-60")}
                          style={{ height: h }}
                        >
                          <span className="flex items-center gap-1 font-bold">
                            {ai && <Sparkles className="size-3 text-aqua-ink" aria-label="Agendada por Toby" />}
                            {fmtTime(a.starts_at, tz)} · {a.customers?.name ?? "Cliente"}
                          </span>
                          <span className="block truncate text-ink-2">{a.services?.name}</span>
                        </summary>
                        <div className="relative z-10 mt-1 w-56 rounded-2xl border border-line bg-surface p-3 text-xs shadow-lg">
                          <p className="font-bold">{a.customers?.name} · {fmtPhone(a.customers?.phone_e164)}</p>
                          <p className="text-ink-3">{STATUS_LABEL[a.status]}</p>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {(["completed", "no_show", "cancelled"] as const).map((st) => (
                              <form key={st} action={setAppointmentStatus}>
                                <input type="hidden" name="id" value={a.id} />
                                <input type="hidden" name="status" value={st} />
                                <button className="rounded-full border border-line px-2.5 py-1 font-bold hover:bg-muted">{STATUS_LABEL[st]}</button>
                              </form>
                            ))}
                          </div>
                        </div>
                      </details>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <Empty title="Agrega a tu equipo en Negocio para ver la agenda." />
        )
      ) : (
        <div className="grid gap-3 md:grid-cols-7">
          {Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)).map((d) => {
            const list = (appts ?? []).filter((a) => toLocalDate(new Date(a.starts_at), tz) === d);
            return (
              <Link key={d} href={nav(d, "dia")} className={cn("min-h-32 rounded-[20px] border border-line bg-surface p-3 hover:border-aqua-ink", d === today && "ring-2 ring-aqua")}>
                <p className="text-xs font-bold text-ink-3 first-letter:uppercase">{new Intl.DateTimeFormat("es-MX", { timeZone: "UTC", weekday: "short", day: "numeric" }).format(new Date(`${d}T12:00:00Z`))}</p>
                <ul className="mt-2 space-y-1.5">
                  {list.map((a) => (
                    <li key={a.id} className={cn("rounded-lg px-2 py-1 text-xs", a.source === "ai_call" ? "bg-aqua/30" : "bg-secondary")}>
                      <span className="font-bold tabular-nums">{fmtTime(a.starts_at, tz)}</span> {a.customers?.name ?? ""}
                    </li>
                  ))}
                  {list.length === 0 && <li className="text-xs text-ink-3">Libre</li>}
                </ul>
              </Link>
            );
          })}
        </div>
      )}

      <Panel title="Agendar a mano" className="mt-6">
        <NewAppointmentForm services={services ?? []} staff={staff ?? []} date={date} />
      </Panel>
    </>
  );
}
