import type { Metadata } from "next";
import Link from "next/link";
import { OUTCOME_LABELS, OutcomeChip } from "@/components/panel/outcome-chip";
import { Empty, PageHeader } from "@/components/panel/ui";
import { requireBusiness } from "@/lib/auth";
import { fmtDateTime, fmtDuration, fmtPhone } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Llamadas" };

const RANGES = { hoy: 1, "7d": 7, "30d": 30 } as const;

function daysAgoIso(days: number) {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

export default async function LlamadasPage({ searchParams }: PageProps<"/llamadas">) {
  const { business } = await requireBusiness();
  const sp = await searchParams;
  const outcome = typeof sp.resultado === "string" && sp.resultado in OUTCOME_LABELS ? sp.resultado : undefined;
  const range = typeof sp.rango === "string" && sp.rango in RANGES ? (sp.rango as keyof typeof RANGES) : "30d";
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 40) : "";
  const since = daysAgoIso(RANGES[range]);

  const supabase = await createClient();
  let query = supabase
    .from("calls")
    .select("id, caller_e164, started_at, duration_s, outcome, summary, customers(name)")
    .eq("business_id", business.id)
    .gte("started_at", since)
    .order("started_at", { ascending: false })
    .limit(100);
  if (outcome) query = query.eq("outcome", outcome);
  if (q) {
    const digits = q.replace(/\D/g, "");
    query = digits.length >= 3 ? query.ilike("caller_e164", `%${digits}%`) : query.ilike("summary", `%${q}%`);
  }
  const { data: calls } = await query;

  const link = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const merged = { resultado: outcome, rango: range, q: q || undefined, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    return `/llamadas?${p.toString()}`;
  };

  return (
    <>
      <PageHeader title="Llamadas" description="Todo lo que Toby atendió, con resumen y transcripción." />
      <div className="mb-5 flex flex-wrap items-center gap-2">
        {(Object.keys(RANGES) as (keyof typeof RANGES)[]).map((r) => (
          <Link key={r} href={link({ rango: r })} className={cn("rounded-full px-4 py-2 text-sm font-bold", r === range ? "bg-bottle text-white" : "border border-line bg-surface")}>
            {r === "hoy" ? "Hoy" : r === "7d" ? "7 días" : "30 días"}
          </Link>
        ))}
        <span className="mx-1 h-6 w-px bg-line" aria-hidden />
        <Link href={link({ resultado: undefined })} className={cn("rounded-full px-3 py-1.5 text-xs font-bold", !outcome ? "bg-aqua text-bottle" : "border border-line bg-surface")}>Todas</Link>
        {["booked", "info", "message", "transferred", "cancelled", "abandoned"].map((o) => (
          <Link key={o} href={link({ resultado: o })} className={cn("rounded-full px-3 py-1.5 text-xs font-bold", o === outcome ? "bg-aqua text-bottle" : "border border-line bg-surface")}>
            {OUTCOME_LABELS[o]}
          </Link>
        ))}
        <form className="ml-auto w-full sm:w-auto" action="/llamadas">
          <input type="hidden" name="rango" value={range} />
          {outcome && <input type="hidden" name="resultado" value={outcome} />}
          <label htmlFor="q" className="sr-only">Buscar</label>
          <input id="q" name="q" defaultValue={q} placeholder="Buscar número o tema" className="h-10 w-full rounded-full border border-line bg-surface px-4 text-sm sm:w-64" />
        </form>
      </div>

      {calls?.length ? (
        <div className="overflow-hidden rounded-[20px] border border-line bg-surface">
          <table className="w-full text-sm">
            <thead className="hidden bg-muted/60 text-left text-xs font-bold text-ink-3 sm:table-header-group">
              <tr>
                <th scope="col" className="px-5 py-3">Quién</th>
                <th scope="col" className="px-5 py-3">Resultado</th>
                <th scope="col" className="px-5 py-3">Resumen</th>
                <th scope="col" className="px-5 py-3 text-right">Cuándo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {calls.map((c) => (
                <tr key={c.id} className="relative block hover:bg-muted/40 sm:table-row">
                  <td className="block px-5 pt-4 sm:table-cell sm:py-4">
                    <Link href={`/llamadas/${c.id}`} className="font-bold after:absolute after:inset-0">
                      {c.customers?.name ?? fmtPhone(c.caller_e164)}
                    </Link>
                    {c.customers?.name && <p className="text-xs text-ink-3">{fmtPhone(c.caller_e164)}</p>}
                  </td>
                  <td className="block px-5 pt-2 sm:table-cell sm:py-4"><OutcomeChip outcome={c.outcome} /></td>
                  <td className="block px-5 pt-2 text-ink-2 sm:table-cell sm:max-w-md sm:py-4"><span className="line-clamp-2">{c.summary ?? "—"}</span></td>
                  <td className="block px-5 pt-1 pb-4 text-xs text-ink-3 sm:table-cell sm:py-4 sm:text-right">
                    {c.started_at ? fmtDateTime(c.started_at, business.timezone) : "—"}<br className="hidden sm:block" />
                    <span className="sm:hidden"> · </span>{fmtDuration(c.duration_s)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="No hay llamadas con esos filtros">Prueba con otro rango de fechas o resultado.</Empty>
      )}
    </>
  );
}
