/**
 * Normalización de teléfonos a E.164. Pensado para México y EE. UU. (Tijuana):
 *   "664 123 4567" → +526641234567 · "52 664…" → +52664… · "+1 619…" → +1619…
 *   "whatsapp:+52…" → +52…
 */
export function normalizePhone(input: string | null | undefined, defaultCountry: "52" | "1" = "52"): string | null {
  if (!input) return null;
  let v = input.trim().replace(/^whatsapp:/i, "");
  const plus = v.startsWith("+");
  const digits = v.replace(/\D/g, "");
  if (!digits) return null;
  if (plus) v = `+${digits}`;
  else if (digits.length === 10) v = `+${defaultCountry}${digits}`;
  else if (digits.length === 12 && digits.startsWith("52")) v = `+${digits}`;
  else if (digits.length === 13 && digits.startsWith("521")) v = `+52${digits.slice(3)}`; // formato móvil antiguo
  else if (digits.length === 11 && digits.startsWith("1")) v = `+${digits}`;
  else v = `+${digits}`;
  // Móviles mexicanos con el "1" antiguo: +521XXXXXXXXXX → +52XXXXXXXXXX
  if (/^\+521\d{10}$/.test(v)) v = `+52${v.slice(4)}`;
  return /^\+[1-9]\d{7,14}$/.test(v) ? v : null;
}

/** Últimos 4 dígitos, para confirmar en voz sin leer todo el número. */
export function lastFour(e164: string): string {
  return e164.slice(-4);
}
