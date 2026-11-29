/**
 * Instrucciones para desviar el número actual del negocio al número de Toby
 * (sección 6.6, paso 4). Códigos MMI estándar GSM, que usan Telcel, AT&T y
 * Movistar en México y la mayoría de los operadores móviles de EE. UU.
 * Algunos operadores cobran el desvío o usan otros códigos: se indica al usuario.
 */
export type ForwardingMode = "no_contesta" | "ocupado" | "siempre" | "inalcanzable";

export const FORWARDING_LABELS: Record<ForwardingMode, string> = {
  no_contesta: "Cuando no contestas",
  ocupado: "Cuando estás en otra llamada",
  siempre: "Siempre (Toby contesta todo)",
  inalcanzable: "Cuando el teléfono está apagado o sin señal",
};

const CODES: Record<ForwardingMode, string> = {
  no_contesta: "61",
  ocupado: "67",
  siempre: "21",
  inalcanzable: "62",
};

export type ForwardingStep = { mode: ForwardingMode; label: string; activate: string; deactivate: string };

export function forwardingSteps(tobyNumberE164: string, modes: ForwardingMode[] = ["no_contesta", "ocupado", "inalcanzable"]): ForwardingStep[] {
  const n = tobyNumberE164.replace(/[^\d+]/g, "");
  return modes.map((mode) => ({
    mode,
    label: FORWARDING_LABELS[mode],
    activate: `**${CODES[mode]}*${n}#`,
    deactivate: `##${CODES[mode]}#`,
  }));
}

/** Desactiva todos los desvíos de golpe. */
export const DEACTIVATE_ALL = "##002#";

export const FORWARDING_NOTES = [
  "Marca el código desde el celular del negocio y presiona llamar. Escucharás o verás una confirmación.",
  "Recomendado: \"cuando no contestas\" + \"ocupado\" + \"apagado\". Así contestas tú cuando puedas y Toby el resto.",
  "Si tu línea es fija (Telmex, Izzi, Totalplay) o los códigos no funcionan, pide a tu compañía el \"desvío de llamadas\" al número de Toby.",
  "Tu compañía puede cobrar las llamadas desviadas como llamadas salientes. Revisa tu plan.",
];
