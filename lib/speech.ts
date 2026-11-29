/**
 * Texto pensado para ser DICHO por Toby (sección 6.3):
 * "a las cuatro y media de la tarde", "doscientos cincuenta pesos",
 * "mañana martes 1 de diciembre".
 */
import { localParts, toLocalDate, addDays } from "@/lib/time";

const UNITS = ["cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez",
  "once", "doce", "trece", "catorce", "quince", "dieciséis", "diecisiete", "dieciocho", "diecinueve", "veinte",
  "veintiuno", "veintidós", "veintitrés", "veinticuatro", "veinticinco", "veintiséis", "veintisiete", "veintiocho", "veintinueve"];
const TENS = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];
const HUNDREDS = ["", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos",
  "setecientos", "ochocientos", "novecientos"];

/** Número a palabras (0 – 999 999). "uno" se apocopa a "un" ante sustantivo. */
export function numberToWords(n: number, apocope = false): string {
  if (!Number.isInteger(n) || n < 0 || n > 999_999) return String(n);
  if (n < 30) {
    const w = UNITS[n]!;
    if (!apocope) return w;
    return n === 21 ? "veintiún" : w.replace(/uno$/, "un");
  }
  if (n < 100) {
    const t = TENS[Math.floor(n / 10)]!;
    const u = n % 10;
    return u === 0 ? t : `${t} y ${numberToWords(u, apocope)}`;
  }
  if (n < 1000) {
    if (n === 100) return "cien";
    const rest = n % 100;
    const h = HUNDREDS[Math.floor(n / 100)]!;
    return rest === 0 ? h : `${h} ${numberToWords(rest, apocope)}`;
  }
  const thousands = Math.floor(n / 1000);
  const rest = n % 1000;
  const head = thousands === 1 ? "mil" : `${numberToWords(thousands, true)} mil`;
  return rest === 0 ? head : `${head} ${numberToWords(rest, apocope)}`;
}

export function spokenPrice(mxn: number | null | undefined): string {
  if (mxn === null || mxn === undefined) return "precio por confirmar";
  const pesos = Math.floor(mxn);
  const cents = Math.round((mxn - pesos) * 100);
  const base = pesos === 1 ? "un peso" : `${numberToWords(pesos, true)} pesos`;
  return cents > 0 ? `${base} con ${numberToWords(cents)} centavos` : base;
}

/** "a las cuatro y media de la tarde", "a la una de la tarde", "a las doce del día". */
export function spokenTime(date: Date, timeZone: string): string {
  const { hour, minute } = localParts(date, timeZone);
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const article = h12 === 1 ? "a la" : "a las";
  const hourWord = h12 === 1 ? "una" : numberToWords(h12);
  let minutes = "";
  if (minute === 15) minutes = " y cuarto";
  else if (minute === 30) minutes = " y media";
  else if (minute > 0) minutes = ` y ${numberToWords(minute)}`;
  let period: string;
  if (hour === 12 && minute === 0) return "a las doce del día";
  if (hour < 6) period = "de la madrugada";
  else if (hour < 12) period = "de la mañana";
  else if (hour < 19) period = "de la tarde";
  else period = "de la noche";
  return `${article} ${hourWord}${minutes} ${period}`;
}

const WEEKDAY_NAMES = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MONTH_NAMES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre",
  "octubre", "noviembre", "diciembre"];

export function weekdayName(weekday: number): string {
  return WEEKDAY_NAMES[weekday] ?? "";
}

/** "hoy", "mañana martes", "el jueves 3 de diciembre". */
export function spokenDay(date: Date, timeZone: string, now: Date = new Date()): string {
  const p = localParts(date, timeZone);
  const day = toLocalDate(date, timeZone);
  const today = toLocalDate(now, timeZone);
  const name = WEEKDAY_NAMES[p.weekday]!;
  if (day === today) return "hoy";
  if (day === addDays(today, 1)) return `mañana ${name}`;
  return `el ${name} ${p.day} de ${MONTH_NAMES[p.month - 1]}`;
}

/** "mañana martes a las cuatro y media de la tarde". */
export function spokenDateTime(date: Date, timeZone: string, now: Date = new Date()): string {
  return `${spokenDay(date, timeZone, now)} ${spokenTime(date, timeZone)}`;
}

/** Fecha larga para mensajes escritos: "martes 1 de diciembre". */
export function writtenDay(date: Date, timeZone: string): string {
  const p = localParts(date, timeZone);
  return `${WEEKDAY_NAMES[p.weekday]} ${p.day} de ${MONTH_NAMES[p.month - 1]}`;
}

/** Hora escrita: "4:30 p. m." */
export function writtenTime(date: Date, timeZone: string): string {
  const { hour, minute } = localParts(date, timeZone);
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:${String(minute).padStart(2, "0")} ${hour < 12 ? "a. m." : "p. m."}`;
}

/** Une opciones de forma natural: "a, b o c". */
export function joinOptions(items: string[], conj = "o"): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} ${conj} ${items.at(-1)}`;
}
