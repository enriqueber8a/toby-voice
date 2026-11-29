import Link from "next/link";
import { LogOut } from "lucide-react";
import { signOut } from "@/app/(auth)/actions";
import { Logo } from "@/components/brand/logo";
import { BottomNav, SideNav } from "@/components/panel/nav";
import { getMemberships, requireBusiness } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { switchBusiness } from "./actions";

export default async function PanelLayout({ children }: LayoutProps<"/">) {
  const { business, role } = await requireBusiness();
  const memberships = await getMemberships();
  const supabase = await createClient();
  const { count } = await supabase
    .from("messages_taken")
    .select("id", { count: "exact", head: true })
    .eq("business_id", business.id)
    .eq("handled", false);
  const pending = count ?? 0;

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[260px_1fr]">
      <a href="#contenido" className="sr-only z-50 rounded-full bg-signal-ink px-4 py-2 font-bold text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        Saltar al contenido
      </a>
      <aside className="sticky top-0 hidden h-dvh flex-col gap-8 bg-bottle p-5 lg:flex">
        <Link href="/dashboard" className="px-2 pt-1" aria-label="Inicio">
          <Logo inverted />
        </Link>
        <SideNav pendingMessages={pending} />
        <div className="mt-auto space-y-3 rounded-[20px] bg-white/5 p-4 text-white">
          {memberships.length > 1 ? (
            <form action={switchBusiness} className="space-y-2">
              <label htmlFor="biz" className="text-xs font-semibold text-white/70">Negocio</label>
              <select id="biz" name="business_id" defaultValue={business.id} className="w-full rounded-full bg-white/10 px-3 py-2 text-sm">
                {memberships.map((m) => (
                  <option key={m.business.id} value={m.business.id} className="text-ink">{m.business.name}</option>
                ))}
              </select>
              <button className="text-xs font-bold text-aqua underline-offset-4 hover:underline">Cambiar</button>
            </form>
          ) : (
            <div>
              <p className="text-xs font-semibold text-white/70">{role === "owner" ? "Dueño" : "Equipo"}</p>
              <p className="font-bold">{business.name}</p>
            </div>
          )}
          <form action={signOut}>
            <button className="flex items-center gap-2 text-sm text-white/70 hover:text-white">
              <LogOut className="size-4" aria-hidden /> Cerrar sesión
            </button>
          </form>
        </div>
      </aside>

      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-paper/90 px-4 py-3 backdrop-blur lg:hidden">
        <Logo />
        <div className="flex items-center gap-3">
          <span className="max-w-[45vw] truncate text-sm font-semibold text-ink-2">{business.name}</span>
          <Link href="/negocio" className="rounded-full border border-line px-3 py-1.5 text-xs font-bold">Negocio</Link>
        </div>
      </header>

      <main id="contenido" className="mx-auto w-full max-w-6xl px-4 pt-6 pb-28 sm:px-6 lg:px-10 lg:pt-10 lg:pb-12">
        {children}
      </main>
      <BottomNav pendingMessages={pending} />
    </div>
  );
}
