import { cn } from "@/lib/utils";

/** Marca de Toby: letrero de aparador + onda de voz. */
export function Logo({ className, inverted = false }: { className?: string; inverted?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <span
        aria-hidden
        className={cn(
          "grid size-8 place-items-center rounded-full",
          inverted ? "bg-aqua text-bottle" : "bg-bottle text-aqua",
        )}
      >
        <svg viewBox="0 0 20 20" className="size-4" fill="currentColor">
          <rect x="2" y="7" width="2.4" height="6" rx="1.2" />
          <rect x="6.2" y="4" width="2.4" height="12" rx="1.2" />
          <rect x="10.4" y="6" width="2.4" height="8" rx="1.2" />
          <rect x="14.6" y="8" width="2.4" height="4" rx="1.2" />
        </svg>
      </span>
      <span className={cn("sign text-xl", inverted ? "text-white" : "text-bottle")}>Toby</span>
    </span>
  );
}
