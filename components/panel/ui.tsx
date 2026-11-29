import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="sign text-4xl text-bottle sm:text-5xl">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-ink-2">{description}</p>}
      </div>
      {actions}
    </div>
  );
}

export function Panel({ title, action, children, className }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-[20px] border border-line bg-surface p-5 sm:p-6", className)}>
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="text-lg font-extrabold text-ink" style={{ fontStretch: "110%" }}>{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, hint, accent = false }: { label: string; value: ReactNode; hint?: ReactNode; accent?: boolean }) {
  return (
    <div className={cn("rounded-[20px] p-5", accent ? "bg-bottle text-white" : "border border-line bg-surface")}>
      <p className={cn("text-sm font-semibold", accent ? "text-white/70" : "text-ink-3")}>{label}</p>
      <p className="sign mt-2 text-4xl tabular-nums">{value}</p>
      {hint && <p className={cn("mt-1 text-sm", accent ? "text-aqua" : "text-ink-3")}>{hint}</p>}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-[20px] border border-dashed border-line px-6 py-10 text-center">
      <p className="font-bold text-ink">{title}</p>
      {children && <div className="mt-1 text-sm text-ink-3">{children}</div>}
    </div>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "warn" | "ok"; children: ReactNode }) {
  const styles = {
    info: { background: "var(--chip-info-bg)", color: "var(--chip-info-fg)" },
    warn: { background: "var(--chip-message-bg)", color: "var(--chip-message-fg)" },
    ok: { background: "var(--chip-booked-bg)", color: "var(--chip-booked-fg)" },
  }[tone];
  return (
    <div role="status" className="rounded-[20px] px-4 py-3 text-sm font-medium" style={styles}>
      {children}
    </div>
  );
}
