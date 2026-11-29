/**
 * Utilidades de fecha/hora por zona horaria, sin dependencias (Intl).
 *
 * Convenciones:
 *   - Fecha local: "YYYY-MM-DD". Hora local: "HH:MM" o "HH:MM:SS".
 *   - Instantes: Date (UTC). Todo se guarda en UTC; se calcula en la zona del negocio.
 *   - weekday: 0 = domingo … 6 = sábado.
 */

const MINUTE = 60_000;
export const MINUTE_MS = MINUTE;

const dtfCache = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
  let f = dtfCache.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      weekday: "short",
    });
    dtfCache.set(timeZone, f);
  }
  return f;
}

const WEEKDAYS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export type LocalParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: number;
};

/** Partes de calendario de un instante en una zona horaria. */
export function localParts(date: Date, timeZone: string): LocalParts {
  const parts = formatter(timeZone).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    hour: Number(get("hour")),
    minute: Number(get("minute")),
    second: Number(get("second")),
    weekday: WEEKDAYS[get("weekday")] ?? 0,
  };
}

/** Desfase (ms) de la zona respecto a UTC en ese instante. */
function offsetMs(date: Date, timeZone: string): number {
  const p = localParts(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

export function parseLocalDate(date: string): { year: number; month: number; day: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) throw new Error(`Fecha inválida: ${date}`);
  return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
}

export function parseTime(time: string): number {
  const m = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(time);
  if (!m) throw new Error(`Hora inválida: ${time}`);
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 24 || min > 59 || (h === 24 && min > 0)) throw new Error(`Hora inválida: ${time}`);
  return h * 60 + min;
}

/**
 * Convierte una fecha + minutos desde medianoche (hora local de `timeZone`) a un
 * instante UTC. Minutos >= 1440 caen en días siguientes. Si la hora local no
 * existe (salto de horario de verano) se recorre hacia adelante.
 */
export function zonedToUtc(date: string, minutesOfDay: number, timeZone: string): Date {
  const { year, month, day } = parseLocalDate(date);
  const naive = Date.UTC(year, month - 1, day, 0, minutesOfDay);
  let guess = naive - offsetMs(new Date(naive), timeZone);
  const second = naive - offsetMs(new Date(guess), timeZone);
  if (second !== guess) guess = second;
  return new Date(guess);
}

/** Fecha local "YYYY-MM-DD" de un instante. */
export function toLocalDate(date: Date, timeZone: string): string {
  const p = localParts(date, timeZone);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/** Minutos desde medianoche local. */
export function localMinutes(date: Date, timeZone: string): number {
  const p = localParts(date, timeZone);
  return p.hour * 60 + p.minute;
}

/** Día de la semana de una fecha de calendario (independiente de zona). */
export function weekdayOf(date: string): number {
  const { year, month, day } = parseLocalDate(date);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function addDays(date: string, days: number): string {
  const { year, month, day } = parseLocalDate(date);
  const d = new Date(Date.UTC(year, month - 1, day + days));
  return d.toISOString().slice(0, 10);
}

export function eachDate(from: string, to: string, maxDays = 62): string[] {
  const out: string[] = [];
  let d = from;
  while (d <= to && out.length < maxDays) {
    out.push(d);
    d = addDays(d, 1);
  }
  return out;
}

export function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * MINUTE);
}

/** Formato de hora "HH:MM" local. */
export function formatLocalTime(date: Date, timeZone: string): string {
  const p = localParts(date, timeZone);
  return `${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
}

/** ISO local sin zona, p. ej. "2026-12-01T16:30" (útil para el LLM). */
export function formatLocalIso(date: Date, timeZone: string): string {
  return `${toLocalDate(date, timeZone)}T${formatLocalTime(date, timeZone)}`;
}

/**
 * Interpreta lo que manda el LLM: ISO con zona ("2026-12-01T16:30:00-08:00" /
 * "...Z") se respeta; ISO sin zona ("2026-12-01T16:30" o "2026-12-01") se
 * interpreta en la zona del negocio.
 */
export function parseFlexibleDateTime(value: string, timeZone: string): Date | null {
  const v = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return zonedToUtc(v, 0, timeZone);
  const local = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/.exec(v);
  if (local) {
    const [, d, h, m] = local;
    return zonedToUtc(d!, Number(h) * 60 + Number(m), timeZone);
  }
  const t = Date.parse(v);
  return Number.isNaN(t) ? null : new Date(t);
}

/** Fecha local de un valor flexible (para rangos de búsqueda). */
export function parseFlexibleDate(value: string, timeZone: string): string | null {
  const v = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const d = parseFlexibleDateTime(v, timeZone);
  return d ? toLocalDate(d, timeZone) : null;
}

/** ISO con desfase local, p. ej. "2026-12-01T16:30:00-08:00" (lo que el LLM devuelve a create_booking). */
export function formatIsoWithOffset(date: Date, timeZone: string): string {
  const p = localParts(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const offsetMin = Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60_000);
  const sign = offsetMin >= 0 ? "+" : "-";
  const abs = Math.abs(offsetMin);
  const off = `${sign}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}:${pad(p.second)}${off}`;
}
