"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AudioLines, CalendarDays, Home, MessageSquareText, PhoneCall, Store } from "lucide-react";
import { cn } from "@/lib/utils";

export const NAV = [
  { href: "/dashboard", label: "Inicio", icon: Home },
  { href: "/llamadas", label: "Llamadas", icon: PhoneCall },
  { href: "/agenda", label: "Agenda", icon: CalendarDays },
  { href: "/recados", label: "Recados", icon: MessageSquareText },
  { href: "/agente", label: "Agente", icon: AudioLines },
  { href: "/negocio", label: "Negocio", icon: Store },
] as const;

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SideNav({ pendingMessages }: { pendingMessages: number }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Principal" className="flex flex-col gap-1">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = isActive(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-full px-4 py-2.5 text-[15px] font-semibold transition-colors",
              active ? "bg-aqua text-bottle" : "text-white/80 hover:bg-white/10 hover:text-white",
            )}
          >
            <Icon className="size-[18px]" aria-hidden />
            <span className="flex-1">{label}</span>
            {href === "/recados" && pendingMessages > 0 && (
              <span className="grid min-w-6 place-items-center rounded-full bg-signal-ink px-1.5 text-xs font-bold text-white">
                {pendingMessages}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

export function BottomNav({ pendingMessages }: { pendingMessages: number }) {
  const pathname = usePathname();
  const items = NAV.filter((n) => n.href !== "/negocio");
  return (
    <nav
      aria-label="Principal"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      <ul className="grid grid-cols-5">
        {items.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex flex-col items-center gap-1 py-2.5 text-[11px] font-semibold",
                  active ? "text-bottle" : "text-ink-3",
                )}
              >
                <span className={cn("grid h-7 w-12 place-items-center rounded-full", active && "bg-aqua/40")}>
                  <Icon className="size-[18px]" aria-hidden />
                </span>
                {label}
                {href === "/recados" && pendingMessages > 0 && (
                  <span className="absolute top-1.5 right-[calc(50%-22px)] size-2.5 rounded-full bg-signal" aria-label={`${pendingMessages} recados pendientes`} />
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
