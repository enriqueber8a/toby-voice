/**
 * Construye el cuerpo de "crear agente" de ElevenLabs a partir de la plantilla
 * del giro (agents/templates/*.json), el prompt (agents/prompts/system_prompt.es.md)
 * y el negocio. Usa los tipos del SDK oficial (@elevenlabs/elevenlabs-js), así
 * los nombres de campo se verifican al compilar.
 *
 * Docs: https://elevenlabs.io/docs/eleven-agents/api-reference/agents/create
 */
import type { ElevenLabs } from "@elevenlabs/elevenlabs-js";
import generico from "@/agents/templates/generico.json";
import peluqueria from "@/agents/templates/peluqueria.json";
import { DYNAMIC_VARIABLE_NAMES } from "./dynamic-variables";

export type AgentTemplate = typeof peluqueria;

const TEMPLATES: AgentTemplate[] = [peluqueria, generico];

export function templateFor(vertical: string): AgentTemplate {
  return TEMPLATES.find((t) => t.vertical.includes(vertical)) ?? generico;
}

export type AgentBusinessInput = {
  id: string;
  name: string;
  vertical: string;
  timezone: string;
  voiceId: string | null;
  audioRetentionDays: number;
  hasTransferPhone: boolean;
};

export type AgentBuildOptions = {
  prompt: string;
  toolIds: string[];
  /** URL pública del webhook de inicio y ID del secreto "Bearer …" en ElevenLabs. */
  initWebhookUrl?: string;
  secretId?: string;
};

export function buildAgentRequest(
  b: AgentBusinessInput,
  o: AgentBuildOptions,
): ElevenLabs.conversationalAi.BodyCreateAgentV1ConvaiAgentsCreatePost {
  const t = templateFor(b.vertical);

  type BuiltIn = NonNullable<NonNullable<NonNullable<ElevenLabs.ConversationalConfig["agent"]>["prompt"]>["builtInTools"]>;
  const builtInTools: BuiltIn = {
    endCall: { type: "system", name: "end_call", description: "", params: { systemToolType: "end_call" } },
    languageDetection: {
      type: "system",
      name: "language_detection",
      description: "Cambia a inglés si el cliente habla en inglés.",
      params: { systemToolType: "language_detection" },
    },
  };
  if (b.hasTransferPhone) {
    builtInTools.transferToNumber = {
      type: "system",
      name: "transfer_to_number",
      description: "Transfiere a una persona del negocio.",
      params: {
        systemToolType: "transfer_to_number",
        transfers: [
          {
            // El número sale de la variable dinámica {{transfer_phone}} (webhook de inicio).
            transferDestination: { type: "phone_dynamic_variable", phoneNumber: "transfer_phone" },
            condition:
              "El cliente pide hablar con una persona, tiene una queja o una emergencia, o no puedes resolver su solicitud.",
            transferType: "conference",
          },
        ],
        enableClientMessage: true,
      },
    };
  }

  const placeholders = Object.fromEntries(DYNAMIC_VARIABLE_NAMES.map((k) => [k, ""]));
  placeholders.business_id = b.id;
  placeholders.business_name = b.name;
  placeholders.greeting = t.default_greeting.replace("{{business_name}}", b.name);
  placeholders.timezone = b.timezone;

  return {
    name: `Toby · ${b.name}`,
    tags: ["toby", b.vertical, `business:${b.id}`],
    conversationConfig: {
      agent: {
        firstMessage: "{{greeting}}",
        language: "es",
        dynamicVariables: { dynamicVariablePlaceholders: placeholders },
        prompt: {
          prompt: o.prompt,
          llm: t.llm as ElevenLabs.Llm,
          temperature: t.temperature,
          toolIds: o.toolIds,
          builtInTools,
          timezone: b.timezone,
        },
      },
      tts: {
        modelId: t.tts_model_id as ElevenLabs.TtsConversationalModel,
        voiceId: b.voiceId ?? t.default_voice_id,
      },
      turn: { turnTimeout: t.turn_timeout },
      conversation: { maxDurationSeconds: t.max_duration_seconds },
      languagePresets: {
        en: {
          overrides: { agent: { firstMessage: t.english_greeting.replace("{{business_name}}", b.name), language: "en" } },
        },
      },
    },
    platformSettings: {
      dataCollection: Object.fromEntries(
        Object.entries(t.data_collection).map(([id, p]) => [id, { type: p.type as ElevenLabs.AnalysisPropertyType, description: p.description }]),
      ),
      evaluation: {
        criteria: t.evaluation_criteria.map((c) => ({ id: c.id, name: c.name, type: "prompt" as const, conversationGoalPrompt: c.prompt })),
      },
      overrides: { enableConversationInitiationClientDataFromWebhook: true },
      workspaceOverrides:
        o.initWebhookUrl && o.secretId
          ? { conversationInitiationClientDataWebhook: { url: o.initWebhookUrl, requestHeaders: { Authorization: { secretId: o.secretId } } } }
          : undefined,
      privacy: { recordVoice: true, retentionDays: b.audioRetentionDays },
      callLimits: undefined,
    },
  };
}

/** Reemplaza {{variables}} de la plantilla que conocemos al construir (no las de la llamada). */
export function renderPrompt(template: string): string {
  return template.trim();
}
