import type { Metadata } from "next";
import { Trash2 } from "lucide-react";
import { BusinessHoursForm, ClosureForm, ServiceForm, StaffForm } from "@/components/panel/business-forms";
import { Empty, PageHeader, Panel } from "@/components/panel/ui";
import { requireBusiness } from "@/lib/auth";
import { getServerEnv } from "@/lib/env.server";
import { listCalendars } from "@/lib/google-calendar";
import { createAdminClient } from "@/lib/supabase/admin";
import { Notice } from "@/components/panel/ui";
import { fmtMoney } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { deleteClosure, deleteService, disconnectGoogle } from "./actions";

export const metadata: Metadata = { title: "Negocio" };

export default async function NegocioPage({ searchParams }: PageProps<"/negocio">) {
  const { business } = await requireBusiness({ owner: true });
  const sp = await searchParams;
  const env = getServerEnv();
  const googleReady = !!env.GOOGLE_CLIENT_ID && !!env.GOOGLE_CLIENT_SECRET;
  const supabase = await createClient();
  const [services, staff, staffHours, staffServices, hours, closures] = await Promise.all([
    supabase.from("services").select("*").eq("business_id", business.id).order("name"),
    supabase.from("staff").select("*").eq("business_id", business.id).order("name"),
    supabase.from("staff_hours").select("staff_id, weekday, opens, closes").eq("business_id", business.id),
    supabase.from("staff_services").select("staff_id, service_id").eq("business_id", business.id),
    supabase.from("business_hours").select("weekday, opens, closes, closed").eq("business_id", business.id),
    supabase.from("business_closures").select("*").eq("business_id", business.id).order("date"),
  ]);
  const { data: google } = await supabase.from("google_connections").select("google_email").eq("business_id", business.id).maybeSingle();
  const calendars = google ? await listCalendars(createAdminClient(), business.id) : [];
  const svc = services.data ?? [];
  const serviceOptions = svc.filter((s) => s.active).map((s) => ({ id: s.id, name: s.name }));

  return (
    <>
      <PageHeader title="Negocio" description="Lo que Toby usa para agendar y responder: servicios, equipo y horarios." />
      <div className="grid gap-6">
        <Panel title="Servicios">
          <div className="space-y-4">
            {svc.length === 0 && <Empty title="Aún no hay servicios">Agrega el primero abajo.</Empty>}
            {svc.map((s) => (
              <details key={s.id} className="rounded-2xl border border-line p-4">
                <summary className="flex cursor-pointer items-center gap-3">
                  <span className="flex-1 font-bold">{s.name}{!s.active && <span className="ml-2 text-xs font-semibold text-ink-3">(inactivo)</span>}</span>
                  <span className="text-sm text-ink-2">{s.duration_min} min · {fmtMoney(s.price_mxn === null ? null : Number(s.price_mxn))}</span>
                </summary>
                <div className="mt-4 space-y-3">
                  <ServiceForm service={{ ...s, price_mxn: s.price_mxn === null ? null : Number(s.price_mxn) }} />
                  <form action={deleteService}>
                    <input type="hidden" name="id" value={s.id} />
                    <button className="inline-flex items-center gap-1.5 text-sm font-bold" style={{ color: "var(--chip-transfer-fg)" }}><Trash2 className="size-4" /> Eliminar</button>
                  </form>
                </div>
              </details>
            ))}
            <div className="rounded-2xl bg-muted/50 p-4">
              <p className="mb-3 text-sm font-bold">Nuevo servicio</p>
              <ServiceForm />
            </div>
          </div>
        </Panel>

        <Panel title="Equipo">
          <div className="space-y-4">
            {(staff.data ?? []).map((p) => (
              <details key={p.id} className="rounded-2xl border border-line p-4">
                <summary className="cursor-pointer font-bold">{p.name}{!p.active && <span className="ml-2 text-xs font-semibold text-ink-3">(inactivo)</span>}</summary>
                <div className="mt-4">
                  <StaffForm
                    calendars={calendars}
                    services={serviceOptions}
                    staff={{
                      id: p.id,
                      name: p.name,
                      active: p.active,
                      serviceIds: (staffServices.data ?? []).filter((x) => x.staff_id === p.id).map((x) => x.service_id),
                      hours: (staffHours.data ?? []).filter((h) => h.staff_id === p.id),
                      googleCalendarId: p.google_calendar_id,
                    }}
                  />
                </div>
              </details>
            ))}
            <div className="rounded-2xl bg-muted/50 p-4">
              <p className="mb-3 text-sm font-bold">Agregar persona</p>
              <StaffForm services={serviceOptions} />
            </div>
          </div>
        </Panel>

        <Panel title="Google Calendar">
          {sp.google === "conectado" && <div className="mb-3"><Notice tone="ok">Google Calendar conectado. Elige el calendario de cada persona en Equipo.</Notice></div>}
          {sp.google === "error" && <div className="mb-3"><Notice tone="warn">No se pudo conectar con Google. Intenta de nuevo.</Notice></div>}
          {google ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm">Conectado como <b>{google.google_email ?? "tu cuenta de Google"}</b>. Las citas se copian al calendario de cada estilista y sus eventos bloquean horarios.</p>
              <form action={disconnectGoogle}><button className="rounded-full border border-line px-4 py-2 text-sm font-bold">Desconectar</button></form>
            </div>
          ) : googleReady ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-ink-2">Opcional: sincroniza la agenda con el Google Calendar de cada estilista.</p>
              <a href="/api/google/connect" className="inline-flex h-11 items-center rounded-full bg-bottle px-5 text-sm font-bold text-white">Conectar Google Calendar</a>
            </div>
          ) : (
            <p className="text-sm text-ink-3">Disponible cuando se configuren las credenciales de Google (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET).</p>
          )}
        </Panel>

        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title="Horario del negocio">
            <BusinessHoursForm hours={hours.data ?? []} />
          </Panel>
          <Panel title="Días cerrados">
            <ul className="mb-4 divide-y divide-line">
              {(closures.data ?? []).map((c) => (
                <li key={c.id} className="flex items-center justify-between py-2 text-sm">
                  <span><b>{new Intl.DateTimeFormat("es-MX", { timeZone: "UTC", weekday: "short", day: "numeric", month: "long", year: "numeric" }).format(new Date(`${c.date}T12:00:00Z`))}</b>{c.reason ? ` · ${c.reason}` : ""}</span>
                  <form action={deleteClosure}>
                    <input type="hidden" name="id" value={c.id} />
                    <button aria-label={`Quitar ${c.date}`} className="grid size-9 place-items-center rounded-full hover:bg-muted"><Trash2 className="size-4" /></button>
                  </form>
                </li>
              ))}
              {(closures.data ?? []).length === 0 && <li className="py-2 text-sm text-ink-3">Sin días cerrados.</li>}
            </ul>
            <ClosureForm />
          </Panel>
        </div>
      </div>
    </>
  );
}
