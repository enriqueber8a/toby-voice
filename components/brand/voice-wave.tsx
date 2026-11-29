import { cn } from "@/lib/utils";

/** Onda de barras rosas animada "cuando Toby habla" (respeta prefers-reduced-motion vía CSS global). */
export function VoiceWave({ bars = 7, className, live = true }: { bars?: number; className?: string; live?: boolean }) {
  return (
    <span aria-hidden className={cn("inline-flex h-6 items-center gap-[3px]", className)}>
      {Array.from({ length: bars }, (_, i) => (
        <span
          key={i}
          className="h-full w-[4px] origin-center rounded-full bg-signal"
          style={
            live
              ? { animation: `voice-bar ${0.9 + (i % 3) * 0.15}s ease-in-out ${i * 0.08}s infinite` }
              : { transform: `scaleY(${0.35 + ((i * 37) % 60) / 100})` }
          }
        />
      ))}
    </span>
  );
}
