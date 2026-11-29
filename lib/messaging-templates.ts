/**
 * Plantillas de mensajes (sección 7). En WhatsApp se envían como plantillas
 * aprobadas por Meta (Content SID + variables numeradas); el mismo texto se usa
 * como respaldo por SMS. Mantén el orden de las variables igual que en Twilio.
 */

export type TemplateName = "cita_confirmada" | "recordatorio" | "recado_dueno";

export const TEMPLATE_TEXT: Record<TemplateName, string> = {
  cita_confirmada:
    "¡Listo, {{1}}! Tu cita de {{2}} con {{3}} es el {{4}} a las {{5}} en {{6}}. Responde CANCELAR si no puedes asistir.",
  recordatorio:
    "Hola, {{1}}. Te recordamos tu cita de {{2}} con {{3}} el {{4}} a las {{5}} en {{6}}. Responde CONFIRMAR o CANCELAR.",
  recado_dueno: "📞 Recado de {{1}} ({{2}}): {{3}}",
};

export function renderTemplate(name: TemplateName, vars: string[]): string {
  return TEMPLATE_TEXT[name].replace(/\{\{(\d+)\}\}/g, (_, n: string) => vars[Number(n) - 1] ?? "");
}

/** Convierte la lista a ContentVariables de Twilio: {"1": "...", "2": "..."}. */
export function contentVariables(vars: string[]): string {
  return JSON.stringify(Object.fromEntries(vars.map((v, i) => [String(i + 1), v.slice(0, 200)])));
}

/** Interpreta la respuesta del cliente por WhatsApp/SMS. */
export function parseReply(body: string): "confirm" | "cancel" | "stop" | null {
  const t = body
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
  if (/^(cancelar|cancela|cancelo|no puedo|no podre|no voy)\b/.test(t)) return "cancel";
  if (/^(confirmar|confirmo|confirmado|si|ok|va|ahi estare|ahi estaremos)\b/.test(t)) return "confirm";
  if (/^(baja|stop|alto)\b/.test(t)) return "stop";
  return null;
}
