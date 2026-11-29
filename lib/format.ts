/** Formatos para el panel (es-MX, zona del negocio). Sin server-only: se usa en ambos lados. */
export function fmtTime(iso: string | Date, tz: string) {
  return new Intl.DateTimeFormat("es-MX", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}
export function fmtDay(iso: string | Date, tz: string) {
  return new Intl.DateTimeFormat("es-MX", { timeZone: tz, weekday: "short", day: "numeric", month: "short" }).format(new Date(iso));
}
export function fmtDateTime(iso: string | Date, tz: string) {
  return `${fmtDay(iso, tz)} · ${fmtTime(iso, tz)}`;
}
export function fmtDuration(s: number | null | undefined) {
  if (!s) return "—";
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m ? `${m} min ${String(r).padStart(2, "0")} s` : `${r} s`;
}
export function fmtMoney(n: number | null | undefined) {
  if (n === null || n === undefined) return "—";
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 }).format(n);
}
export function fmtPhone(e164: string | null | undefined) {
  if (!e164) return "Número oculto";
  const m = /^\+52(\d{3})(\d{3})(\d{4})$/.exec(e164) ?? /^\+1(\d{3})(\d{3})(\d{4})$/.exec(e164);
  return m ? `${m[1]} ${m[2]} ${m[3]}` : e164;
}
export function relativeFrom(iso: string, now = new Date()) {
  const diff = Math.round((now.getTime() - new Date(iso).getTime()) / 60000);
  if (diff < 1) return "ahora";
  if (diff < 60) return `hace ${diff} min`;
  if (diff < 1440) return `hace ${Math.floor(diff / 60)} h`;
  return `hace ${Math.floor(diff / 1440)} d`;
}
