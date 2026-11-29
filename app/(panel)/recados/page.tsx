import type { Metadata } from "next";
import Link from "next/link";
import { Check, Phone, RotateCcw } from "lucide-react";
import { Empty, PageHeader } from "@/components/panel/ui";
import { requireBusiness } from "@/lib/auth";
import { fmtDateTime, fmtPhone } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { toggleMessage } from "./actions";

export const metadata: Metadata = { title: "Recados" };

export default async function RecadosPage({ searchParams }: PageProps<"/recados">) {
  const { business } = await requireBusiness();
  const sp = await searchParams;
  const showHandled = sp.ver === "atendidos";
  const supabase = await createClient();
  const { data } = await supabase
    .from("messages_taken")
    .select("id, caller_name, caller_e164, body, handled, created_at, call_id")
    .eq("business_id", business.id)
    .eq("handled", showHandled)
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <>
      <PageHeader title="Recados" description="Lo que Toby anotó cuando no pudo resolver ni transferir." />
      <div className="mb-5 flex gap-2">
        <Link href="/recados" className={cn("rounded-full px-4 py-2 text-sm font-bold", !showHandled ? "bg-bottle text-white" : "border border-line bg-surface")}>Pendientes</Link>
        <Link href="/recados?ver=atendidos" className={cn("rounded-full px-4 py-2 text-sm font-bold", showHandled ? "bg-bottle text-white" : "border border-line bg-surface")}>Atendidos</Link>
      </div>
      {data?.length ? (
        <ul className="grid gap-3 md:grid-cols-2">
          {data.map((m) => (
            <li key={m.id} className="flex flex-col rounded-[20px] border border-line bg-surface p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-bold">{m.caller_name ?? "Sin nombre"}</p>
                  <p className="text-xs text-ink-3">{fmtDateTime(m.created_at, business.timezone)}</p>
                </div>
                {m.call_id && <Link href={`/llamadas/${m.call_id}`} className="text-xs font-bold text-aqua-ink">Ver llamada</Link>}
              </div>
              <p className="mt-3 flex-1 text-[15px] leading-relaxed">{m.body}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {m.caller_e164 && (
                  <a href={`tel:${m.caller_e164}`} className="inline-flex h-11 items-center gap-2 rounded-full bg-bottle px-4 text-sm font-bold text-white">
                    <Phone className="size-4" aria-hidden /> Llamar {fmtPhone(m.caller_e164)}
                  </a>
                )}
                <form action={toggleMessage}>
                  <input type="hidden" name="id" value={m.id} />
                  <input type="hidden" name="handled" value={String(!m.handled)} />
                  <button className="inline-flex h-11 items-center gap-2 rounded-full border border-line px-4 text-sm font-bold">
                    {m.handled ? <><RotateCcw className="size-4" aria-hidden /> Marcar pendiente</> : <><Check className="size-4" aria-hidden /> Marcar atendido</>}
                  </button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <Empty title={showHandled ? "No hay recados atendidos" : "No hay recados pendientes"}>Toby avisa por WhatsApp cuando deja uno nuevo.</Empty>
      )}
    </>
  );
}
