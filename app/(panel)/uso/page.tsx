import type { Metadata } from "next";
import { PageHeader, Panel, Stat } from "@/components/panel/ui";
import { requireBusiness } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { addDays, toLocalDate, zonedToUtc } from "@/lib/time";

export const metadata: Metadata = { title: "Uso" };

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export default async function UsoPage() {
  const { business } = await requireBusiness();
  const tz = business.timezone;
  const today = toLocalDate(new Date(), tz);
  const [y, m] = today.split("-").map(Number) as [number, number];
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-01`;
  });
  const since = zonedToUtc(months.at(-1)!, 0, tz).toISOString();
  const supabase = await createClient();
  const { data } = await supabase.from("calls").select("started_at, duration_s, cost_credits, outcome").eq("business_id", business.id).gte("started_at", since);

  const rows = months.map((start) => {
    const end = addDays(start, 40).slice(0, 8) + "01";
    const inMonth = (data ?? []).filter((c) => c.started_at && toLocalDate(new Date(c.started_at), tz) >= start && toLocalDate(new Date(c.started_at), tz) < end);
    return {
      label: `${MONTHS[Number(start.slice(5, 7)) - 1]} ${start.slice(0, 4)}`,
      calls: inMonth.length,
      minutes: Math.ceil(inMonth.reduce((s, c) => s + (c.duration_s ?? 0), 0) / 60),
      credits: inMonth.reduce((s, c) => s + (c.cost_credits ?? 0), 0),
      booked: inMonth.filter((c) => c.outcome === "booked").length,
    };
  });
  const current = rows[0]!;
  const limit = business.monthly_minutes_limit;

  return (
    <>
      <PageHeader title="Uso" description={`Plan ${business.plan}: ${limit} minutos al mes. Al llegar al límite, Toby solo toma recados y transfiere.`} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Minutos este mes" value={`${current.minutes}`} hint={`de ${limit}`} accent />
        <Stat label="Llamadas" value={current.calls} />
        <Stat label="Citas agendadas" value={current.booked} />
        <Stat label="Créditos ElevenLabs" value={current.credits.toLocaleString("es-MX")} />
      </div>
      <Panel title="Últimos 6 meses" className="mt-6">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-ink-3">
            <tr><th scope="col" className="py-2">Mes</th><th scope="col">Llamadas</th><th scope="col">Minutos</th><th scope="col">Citas</th><th scope="col" className="text-right">Créditos</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => (
              <tr key={r.label}>
                <td className="py-2 font-bold">{r.label}</td><td>{r.calls}</td><td>{r.minutes}</td><td>{r.booked}</td>
                <td className="text-right tabular-nums">{r.credits.toLocaleString("es-MX")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </>
  );
}
