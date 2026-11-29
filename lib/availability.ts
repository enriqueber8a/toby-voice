/**
 * Motor de disponibilidad (sección 6.4) — el corazón de Toby.
 *
 * Función pura: recibe la configuración del negocio y las citas existentes y
 * devuelve horarios libres. No toca la base de datos (eso vive en booking.ts),
 * así se prueba exhaustivamente.
 *
 * Reglas:
 *   - Disponible = horario del negocio ∩ horario del staff ∩ staff que hace el
 *     servicio − citas existentes (incluido su buffer) − cierres.
 *   - Un slot ocupa [inicio, inicio + duración + buffer) y debe terminar su
 *     duración dentro del horario (el buffer puede pasar del cierre: es limpieza).
 *   - Granularidad de 15 min alineada a la hora local. Nada en el pasado ni con
 *     menos de `minNoticeMin` de anticipación.
 *   - Cálculo en la zona del negocio; los instantes devueltos son UTC.
 *   - Un horario con cierre <= apertura cruza la medianoche.
 *   - Staff sin ningún horario propio usa el del negocio (ver DECISIONES.md).
 */

import {
  MINUTE_MS,
  addDays,
  eachDate,
  localMinutes,
  parseTime,
  weekdayOf,
  zonedToUtc,
} from "@/lib/time";

export type HoursRow = {
  weekday: number;
  opens: string | null;
  closes: string | null;
  closed?: boolean;
};

export type StaffInput = {
  id: string;
  name: string;
  active: boolean;
  serviceIds: readonly string[];
  hours: readonly HoursRow[];
};

export type ServiceInput = {
  id: string;
  durationMin: number;
  bufferMin: number;
};

export type BusyInterval = {
  staffId: string;
  start: Date;
  /** ends_at + buffer (columna blocked_until). */
  end: Date;
};

export type PartOfDay = "mañana" | "tarde" | "noche";

export type AvailabilityInput = {
  timezone: string;
  now: Date;
  /** Fechas locales "YYYY-MM-DD" inclusivas. */
  dateFrom: string;
  dateTo?: string;
  service: ServiceInput;
  staff: readonly StaffInput[];
  businessHours: readonly HoursRow[];
  /** Fechas locales cerradas. */
  closures: readonly string[];
  busy: readonly BusyInterval[];
  staffId?: string;
  partOfDay?: PartOfDay;
  minNoticeMin?: number;
  /** Días hacia adelante permitidos (desde hoy local). */
  horizonDays?: number;
  granularityMin?: number;
  maxSlots?: number;
  /** Separación mínima entre horarios ofrecidos, para no ofrecer 4:00, 4:15, 4:30… */
  minGapMin?: number;
  /** Excluye una cita existente (al reprogramarla no choca consigo misma). */
  ignoreAppointmentStart?: { staffId: string; start: Date };
};

export type Slot = {
  start: Date;
  end: Date;
  staffId: string;
  staffName: string;
};

export const PART_OF_DAY_RANGES: Record<PartOfDay, [number, number]> = {
  mañana: [0, 12 * 60],
  tarde: [12 * 60, 19 * 60],
  noche: [19 * 60, 24 * 60],
};

export const DEFAULTS = {
  minNoticeMin: 30,
  horizonDays: 60,
  granularityMin: 15,
  maxSlots: 5,
  minGapMin: 30,
  maxRangeDays: 14,
} as const;

type Interval = { start: number; end: number }; // epoch ms

/** Tramos (en UTC) de un horario semanal para una fecha local. */
export function windowsForDate(rows: readonly HoursRow[], date: string, timezone: string): Interval[] {
  const weekday = weekdayOf(date);
  const out: Interval[] = [];
  for (const row of rows) {
    if (row.weekday !== weekday || row.closed || !row.opens || !row.closes) continue;
    const opens = parseTime(row.opens);
    let closes = parseTime(row.closes);
    if (closes <= opens) closes += 24 * 60; // cruza medianoche
    out.push({
      start: zonedToUtc(date, opens, timezone).getTime(),
      end: zonedToUtc(date, closes, timezone).getTime(),
    });
  }
  return mergeIntervals(out);
}

export function mergeIntervals(intervals: Interval[]): Interval[] {
  const sorted = [...intervals].sort((a, b) => a.start - b.start);
  const out: Interval[] = [];
  for (const iv of sorted) {
    const last = out[out.length - 1];
    if (last && iv.start <= last.end) last.end = Math.max(last.end, iv.end);
    else out.push({ ...iv });
  }
  return out;
}

export function intersect(a: Interval[], b: Interval[]): Interval[] {
  const out: Interval[] = [];
  for (const x of a) {
    for (const y of b) {
      const start = Math.max(x.start, y.start);
      const end = Math.min(x.end, y.end);
      if (end > start) out.push({ start, end });
    }
  }
  return mergeIntervals(out);
}

function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

/** Siguiente múltiplo de la granularidad en hora local (>= t). */
function alignUp(t: number, timezone: string, granularityMin: number): number {
  const minutes = localMinutes(new Date(t), timezone);
  const seconds = new Date(t).getUTCSeconds() * 1000 + new Date(t).getUTCMilliseconds();
  const base = t - seconds;
  const rem = minutes % granularityMin;
  if (rem === 0 && seconds === 0) return t;
  return base + (granularityMin - rem) * MINUTE_MS;
}

/** Todos los slots libres (sin recortar a maxSlots), ordenados por inicio y staff. */
export function findAllSlots(input: AvailabilityInput): Slot[] {
  const tz = input.timezone;
  const granularity = input.granularityMin ?? DEFAULTS.granularityMin;
  const minNotice = input.minNoticeMin ?? DEFAULTS.minNoticeMin;
  const horizon = input.horizonDays ?? DEFAULTS.horizonDays;
  const durationMs = input.service.durationMin * MINUTE_MS;
  const blockMs = (input.service.durationMin + input.service.bufferMin) * MINUTE_MS;
  const earliest = input.now.getTime() + minNotice * MINUTE_MS;

  const today = localDateOf(input.now, tz);
  const lastAllowed = addDays(today, horizon);
  const from = input.dateFrom < today ? today : input.dateFrom;
  let to = input.dateTo && input.dateTo >= from ? input.dateTo : from;
  const maxTo = addDays(from, DEFAULTS.maxRangeDays - 1);
  if (to > maxTo) to = maxTo;
  if (to > lastAllowed) to = lastAllowed;
  if (from > to) return [];

  const closures = new Set(input.closures);
  const eligible = input.staff.filter(
    (s) =>
      s.active &&
      s.serviceIds.includes(input.service.id) &&
      (!input.staffId || s.id === input.staffId),
  );
  if (eligible.length === 0) return [];

  const busyByStaff = new Map<string, Interval[]>();
  for (const b of input.busy) {
    if (
      input.ignoreAppointmentStart &&
      b.staffId === input.ignoreAppointmentStart.staffId &&
      b.start.getTime() === input.ignoreAppointmentStart.start.getTime()
    ) {
      continue;
    }
    const list = busyByStaff.get(b.staffId) ?? [];
    list.push({ start: b.start.getTime(), end: b.end.getTime() });
    busyByStaff.set(b.staffId, list);
  }

  const slots: Slot[] = [];
  for (const date of eachDate(from, to)) {
    if (closures.has(date)) continue;
    const businessWindows = windowsForDate(input.businessHours, date, tz);
    if (businessWindows.length === 0) continue;

    for (const staff of eligible) {
      const staffWindows =
        staff.hours.length > 0 ? windowsForDate(staff.hours, date, tz) : businessWindows;
      const windows = intersect(businessWindows, staffWindows);
      const busy = busyByStaff.get(staff.id) ?? [];

      for (const w of windows) {
        for (
          let t = alignUp(Math.max(w.start, earliest), tz, granularity);
          t + durationMs <= w.end;
          t += granularity * MINUTE_MS
        ) {
          // Un slot que empieza en un día pertenece a ese día aunque el tramo cruce medianoche.
          if (input.partOfDay && !inPartOfDay(t, tz, input.partOfDay, date)) continue;
          if (busy.some((b) => overlaps(t, t + blockMs, b.start, b.end))) continue;
          slots.push({
            start: new Date(t),
            end: new Date(t + durationMs),
            staffId: staff.id,
            staffName: staff.name,
          });
        }
      }
    }
  }

  return slots.sort((a, b) => a.start.getTime() - b.start.getTime() || a.staffName.localeCompare(b.staffName));
}

function localDateOf(d: Date, tz: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  return parts;
}

function inPartOfDay(t: number, tz: string, part: PartOfDay, date: string): boolean {
  const slotDate = localDateOf(new Date(t), tz);
  // Después de medianoche (horario que cruza) cuenta como "noche" del día anterior.
  const minutes = slotDate === date ? localMinutes(new Date(t), tz) : 24 * 60 - 1;
  const [a, b] = PART_OF_DAY_RANGES[part];
  return minutes >= a && minutes < b;
}

/**
 * Horarios para ofrecer al cliente: uno por hora de inicio (si no pidió staff,
 * el primero disponible), separados al menos `minGapMin`, máximo `maxSlots`.
 */
export function findAvailability(input: AvailabilityInput): Slot[] {
  const maxSlots = input.maxSlots ?? DEFAULTS.maxSlots;
  const gapMs = (input.minGapMin ?? DEFAULTS.minGapMin) * MINUTE_MS;
  const all = findAllSlots(input);

  const byStart = new Map<number, Slot>();
  for (const s of all) {
    const key = s.start.getTime();
    if (!byStart.has(key)) byStart.set(key, s);
  }

  const picked: Slot[] = [];
  let lastStart = -Infinity;
  for (const s of byStart.values()) {
    if (s.start.getTime() - lastStart < gapMs) continue;
    picked.push(s);
    lastStart = s.start.getTime();
    if (picked.length >= maxSlots) break;
  }
  return picked;
}

/** ¿Está libre exactamente este horario para este staff? (validación previa a reservar) */
export function isSlotAvailable(input: AvailabilityInput, start: Date, staffId: string): boolean {
  const date = localDateOf(start, input.timezone);
  return findAllSlots({ ...input, dateFrom: date, dateTo: date, staffId, partOfDay: undefined }).some(
    (s) => s.start.getTime() === start.getTime(),
  );
}
