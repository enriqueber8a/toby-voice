import { cn } from "@/lib/utils";

const MAP: Record<string, { label: string; bg: string; fg: string }> = {
  booked: { label: "Agendó", bg: "var(--chip-booked-bg)", fg: "var(--chip-booked-fg)" },
  rescheduled: { label: "Reprogramó", bg: "var(--chip-booked-bg)", fg: "var(--chip-booked-fg)" },
  cancelled: { label: "Canceló", bg: "#ECEFEA", fg: "#33453F" },
  info: { label: "Informó", bg: "var(--chip-info-bg)", fg: "var(--chip-info-fg)" },
  message: { label: "Recado", bg: "var(--chip-message-bg)", fg: "var(--chip-message-fg)" },
  transferred: { label: "Transfirió", bg: "var(--chip-transfer-bg)", fg: "var(--chip-transfer-fg)" },
  abandoned: { label: "Colgó", bg: "#ECEFEA", fg: "#4E5E59" },
  spam: { label: "Spam", bg: "#ECEFEA", fg: "#4E5E59" },
};

export function OutcomeChip({ outcome, className }: { outcome: string | null; className?: string }) {
  const o = MAP[outcome ?? ""] ?? { label: "En curso", bg: "#E3F4F3", fg: "#1A7F84" };
  return (
    <span
      className={cn("inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold whitespace-nowrap", className)}
      style={{ background: o.bg, color: o.fg }}
    >
      {o.label}
    </span>
  );
}

export const OUTCOME_LABELS = Object.fromEntries(Object.entries(MAP).map(([k, v]) => [k, v.label]));
