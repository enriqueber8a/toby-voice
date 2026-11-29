import { z } from "zod";

/**
 * Esquemas de entrada de las server tools (sección 6.4).
 *
 * Además de los parámetros que llena el LLM, cada tool recibe variables
 * dinámicas que configura la plantilla del agente (no el LLM):
 *   business_id      ← {{business_id}} (lo pone nuestro webhook de inicio)
 *   caller_phone     ← {{system__caller_id}} / {{caller_phone}}
 *   conversation_id  ← {{system__conversation_id}}
 *   agent_id         ← {{system__agent_id}}
 * Ver agents/templates/*.json.
 */

const trimmed = (max: number) => z.string().trim().min(1).max(max);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : undefined));

export const contextSchema = z.object({
  business_id: z.uuid({ error: "business_id inválido" }),
  caller_phone: optionalText(32),
  conversation_id: optionalText(128),
  agent_id: optionalText(128),
});

export const partOfDaySchema = z
  .string()
  .trim()
  .toLowerCase()
  .transform((v) => v.normalize("NFD").replace(/[̀-ͯ]/g, ""))
  .pipe(z.enum(["manana", "tarde", "noche"]))
  .transform((v) => (v === "manana" ? ("mañana" as const) : v));

const TOPICS = ["precios", "horarios", "ubicacion", "politicas", "servicios", "otro"] as const;

export const toolSchemas = {
  check_availability: contextSchema.extend({
    service: trimmed(120),
    date_from: trimmed(40),
    date_to: optionalText(40),
    staff_name: optionalText(60),
    part_of_day: partOfDaySchema.optional().or(z.literal("").transform(() => undefined)),
  }),
  create_booking: contextSchema.extend({
    service_id: z.uuid(),
    staff_id: z.uuid(),
    start: trimmed(40),
    customer_name: trimmed(80),
    customer_phone: optionalText(32),
  }),
  find_booking: contextSchema.extend({
    customer_phone: optionalText(32),
  }),
  reschedule_booking: contextSchema.extend({
    appointment_id: z.uuid(),
    new_start: trimmed(40),
    staff_id: z.uuid().optional().or(z.literal("").transform(() => undefined)),
  }),
  cancel_booking: contextSchema.extend({
    appointment_id: z.uuid(),
    reason: optionalText(300),
  }),
  get_business_info: contextSchema.extend({
    topic: z
      .string()
      .trim()
      .toLowerCase()
      .transform((v) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, ""))
      .transform((v) => (TOPICS.includes(v as (typeof TOPICS)[number]) ? (v as (typeof TOPICS)[number]) : "otro")),
    question: optionalText(300),
  }),
  take_message: contextSchema.extend({
    caller_name: trimmed(80),
    message: trimmed(1000),
    callback_phone: optionalText(32),
  }),
} as const;

export type ToolName = keyof typeof toolSchemas;
export const TOOL_NAMES = Object.keys(toolSchemas) as ToolName[];
export type ToolInput<T extends ToolName> = z.infer<(typeof toolSchemas)[T]>;

export function isToolName(name: string): name is ToolName {
  return Object.hasOwn(toolSchemas, name);
}
