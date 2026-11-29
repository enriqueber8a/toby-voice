/**
 * Definiciones de las webhook tools para ElevenLabs (tool_config de
 * POST /v1/convai/tools). Fuente de verdad: lib/tools/schemas.ts; una prueba
 * verifica que ambos coincidan.
 *
 * Docs:
 *   https://elevenlabs.io/docs/api-reference/tools/create
 *   https://elevenlabs.io/docs/eleven-agents/customization/personalization/dynamic-variables
 *     ("dynamic_variable": el parámetro se llena con la variable, no con el LLM)
 */
import type { ToolName } from "@/lib/tools/schemas";

type Prop =
  | { type: "string" | "integer" | "number" | "boolean"; description: string; enum?: string[] }
  | { type: "string"; dynamic_variable: string };

export type WebhookToolConfig = {
  type: "webhook";
  name: ToolName;
  description: string;
  response_timeout_secs: number;
  api_schema: {
    url: string;
    method: "POST";
    request_headers: Record<string, string | { secret_id: string }>;
    request_body_schema: { type: "object"; required: string[]; properties: Record<string, Prop> };
  };
};

/** Parámetros que NO llena el LLM: vienen de variables dinámicas. */
export const CONTEXT_PROPS: Record<string, Prop> = {
  business_id: { type: "string", dynamic_variable: "business_id" },
  caller_phone: { type: "string", dynamic_variable: "system__caller_id" },
  conversation_id: { type: "string", dynamic_variable: "system__conversation_id" },
  agent_id: { type: "string", dynamic_variable: "system__agent_id" },
};

const s = (description: string, extra: { enum?: string[] } = {}): Prop => ({ type: "string", description, ...extra });

type Spec = { description: string; props: Record<string, Prop>; required: string[] };

export const TOOL_SPECS: Record<ToolName, Spec> = {
  check_availability: {
    description:
      "Busca horarios libres para un servicio en una fecha o rango. Úsala SIEMPRE antes de ofrecer horarios; nunca inventes disponibilidad. Devuelve hasta 5 horarios y un texto sugerido en 'say'.",
    props: {
      service: s("Servicio que pide el cliente, en sus palabras (ej. 'fade', 'corte de caballero', 'tinte')."),
      date_from: s("Fecha desde la que buscar, formato YYYY-MM-DD, en la zona del negocio. Calcula 'mañana' o 'el viernes' a partir de {{today_date}}."),
      date_to: s("Fecha final opcional (YYYY-MM-DD) para buscar en un rango."),
      staff_name: s("Nombre de la persona del equipo que prefiere el cliente, si mencionó a alguien."),
      part_of_day: s("Parte del día preferida, si la mencionó.", { enum: ["mañana", "tarde", "noche"] }),
    },
    required: ["service", "date_from"],
  },
  create_booking: {
    description:
      "Crea la cita. Úsala SOLO después de repetir el resumen (servicio, con quién, día, hora y precio) y recibir un 'sí' explícito del cliente. Si responde ok:false, ofrece las alternativas.",
    props: {
      service_id: s("service_id devuelto por check_availability."),
      staff_id: s("staff_id del horario elegido (de check_availability)."),
      start: s("Valor 'start' exacto del horario elegido, tal cual lo devolvió check_availability."),
      customer_name: s("Nombre del cliente."),
      customer_phone: s("Teléfono para WhatsApp solo si el cliente dio uno distinto al número desde el que llama."),
    },
    required: ["service_id", "staff_id", "start", "customer_name"],
  },
  find_booking: {
    description: "Encuentra las próximas citas del cliente que llama (por su número). Úsala antes de mover o cancelar.",
    props: {
      customer_phone: s("Solo si no hay número de origen (pruebas web): teléfono con el que se registró la cita."),
    },
    required: [],
  },
  reschedule_booking: {
    description: "Mueve una cita existente a otro horario. Antes confirma el nuevo horario con check_availability y con el cliente.",
    props: {
      appointment_id: s("id de la cita (de find_booking)."),
      new_start: s("Nuevo inicio: el valor 'start' de check_availability."),
      staff_id: s("staff_id si cambia de persona; omítelo si es la misma."),
    },
    required: ["appointment_id", "new_start"],
  },
  cancel_booking: {
    description: "Cancela una cita del cliente que llama. Confirma antes con el cliente. Informa la política de cancelación que devuelve.",
    props: {
      appointment_id: s("id de la cita (de find_booking)."),
      reason: s("Motivo, si lo dijo."),
    },
    required: ["appointment_id"],
  },
  get_business_info: {
    description:
      "Datos actualizados del negocio: precios, horarios, festivos, políticas, dirección y preguntas frecuentes. Responde SOLO con lo que devuelva; si no está, ofrece un recado o transferir.",
    props: {
      topic: s("Tema de la pregunta.", { enum: ["precios", "horarios", "ubicacion", "politicas", "servicios", "otro"] }),
      question: s("La pregunta del cliente en sus palabras."),
    },
    required: ["topic"],
  },
  take_message: {
    description: "Deja un recado para el negocio cuando no puedes resolver ni transferir. Confirma nombre y número para devolver la llamada.",
    props: {
      caller_name: s("Nombre de quien deja el recado."),
      message: s("El recado, breve y claro."),
      callback_phone: s("Número para devolver la llamada si es distinto al número desde el que llama."),
    },
    required: ["caller_name", "message"],
  },
};

/**
 * tool_config listo para la API/CLI. `secretId` es el ID del secreto en
 * ElevenLabs cuyo valor es "Bearer <AGENT_TOOL_SECRET>".
 */
export function buildToolConfigs(baseUrl: string, secretId: string): WebhookToolConfig[] {
  const url = baseUrl.replace(/\/$/, "");
  return (Object.keys(TOOL_SPECS) as ToolName[]).map((name) => {
    const spec = TOOL_SPECS[name];
    return {
      type: "webhook",
      name,
      description: spec.description,
      response_timeout_secs: 5,
      api_schema: {
        url: `${url}/api/agent/tools/${name}`,
        method: "POST",
        request_headers: { Authorization: { secret_id: secretId } },
        request_body_schema: {
          type: "object",
          required: ["business_id", ...spec.required],
          properties: { ...CONTEXT_PROPS, ...spec.props },
        },
      },
    };
  });
}
