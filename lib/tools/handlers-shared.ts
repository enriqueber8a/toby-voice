import type { BusinessContext } from "@/lib/business-data";
import { spokenTime, weekdayName } from "@/lib/speech";
import { toLocalDate } from "@/lib/time";

export function hoursSummary(ctx: BusinessContext): string {
  const days = [1, 2, 3, 4, 5, 6, 0].map((d) => {
    const rows = ctx.hours.filter((h) => h.weekday === d && !h.closed && h.opens && h.closes);
    if (rows.length === 0) return `${weekdayName(d)}: cerrado`;
    return `${weekdayName(d)}: ${rows.map((r) => `${r.opens!.slice(0, 5)} a ${r.closes!.slice(0, 5)}`).join(" y ")}`;
  });
  return days.join("; ");
}

export function hoursToday(ctx: BusinessContext, now: Date): string {
  const tz = ctx.business.timezone;
  const today = toLocalDate(now, tz);
  if (ctx.closures.includes(today)) return "hoy está cerrado";
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
  const rows = ctx.hours.filter((h) => h.weekday === weekday && !h.closed && h.opens && h.closes);
  if (rows.length === 0) return "hoy está cerrado";
  const fmt = (t: string) => {
    const [h, m] = t.split(":").map(Number);
    return spokenTime(new Date(Date.UTC(2000, 0, 1, h!, m!)), "UTC").replace(/^a las? /, "");
  };
  return rows.map((r) => `de ${fmt(r.opens!)} a ${fmt(r.closes!)}`).join(" y ");
}

export function servicesList(ctx: BusinessContext): string {
  return ctx.services
    .map((s) => `${s.name} (${s.duration_min} min, ${s.price_mxn === null ? "precio por confirmar" : `$${Number(s.price_mxn)}`})`)
    .join("; ");
}

