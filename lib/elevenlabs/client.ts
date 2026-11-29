import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import type { Db } from "@/lib/business-data";
import { getServerEnv, requireServerEnv } from "@/lib/env.server";
import { buildAgentRequest, renderPrompt } from "./agent-config";
import { buildToolConfigs } from "./tool-definitions";

/**
 * Provisión en ElevenLabs (sección 6.6).
 *
 * Modelo: las 7 webhook tools y el secreto Bearer son COMPARTIDOS por toda la
 * plataforma (el negocio llega como variable dinámica). Se crean una vez con
 * `pnpm elevenlabs:setup` y sus IDs van en ELEVENLABS_TOOL_IDS /
 * ELEVENLABS_TOOL_SECRET_ID. Cada negocio tiene su propio agente.
 *
 * Docs: https://elevenlabs.io/docs/api-reference/tools/create
 *       https://elevenlabs.io/docs/eleven-agents/api-reference/agents/create
 *       https://elevenlabs.io/docs/eleven-agents/phone-numbers/twilio-integration/native-integration
 */

export interface ElevenLabsPort {
  createSecret(name: string, value: string): Promise<string>;
  createTool(config: unknown): Promise<string>;
  createAgent(body: ReturnType<typeof buildAgentRequest>): Promise<string>;
  updateAgent(agentId: string, body: ReturnType<typeof buildAgentRequest>): Promise<void>;
  importTwilioNumber(input: { phoneNumber: string; label: string; agentId: string }): Promise<string>;
}

const API = "https://api.elevenlabs.io";

export function createElevenLabsPort(): ElevenLabsPort {
  const { ELEVENLABS_API_KEY: apiKey } = requireServerEnv("ELEVENLABS_API_KEY");
  const sdk = new ElevenLabsClient({ apiKey });
  return {
    async createSecret(name, value) {
      const res = await sdk.conversationalAi.secrets.create({ name, value });
      return res.secretId;
    },
    async createTool(config) {
      // REST directo: buildToolConfigs ya está en el formato de la API (snake_case).
      const res = await fetch(`${API}/v1/convai/tools`, {
        method: "POST",
        headers: { "xi-api-key": apiKey, "content-type": "application/json" },
        body: JSON.stringify({ tool_config: config }),
      });
      if (!res.ok) throw new Error(`ElevenLabs tools.create ${res.status}: ${await res.text()}`);
      const json = (await res.json()) as { id: string };
      return json.id;
    },
    async createAgent(body) {
      const res = await sdk.conversationalAi.agents.create(body);
      return res.agentId;
    },
    async updateAgent(agentId, body) {
      await sdk.conversationalAi.agents.update(agentId, {
        conversationConfig: body.conversationConfig,
        platformSettings: body.platformSettings,
        name: body.name,
        tags: body.tags,
      });
    },
    async importTwilioNumber({ phoneNumber, label, agentId }) {
      const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN } = requireServerEnv("TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN");
      const res = await sdk.conversationalAi.phoneNumbers.create({
        provider: "twilio",
        phoneNumber,
        label,
        sid: TWILIO_ACCOUNT_SID,
        token: TWILIO_AUTH_TOKEN,
        agentId,
        supportsInbound: true,
        supportsOutbound: false,
      });
      return res.phoneNumberId;
    },
  };
}

export async function loadSystemPrompt(): Promise<string> {
  const file = path.join(process.cwd(), "agents", "prompts", "system_prompt.es.md");
  return renderPrompt(await readFile(file, "utf8"));
}

/** Crea el secreto y las tools compartidas. Devuelve los IDs para el .env. */
export async function setupSharedTools(port: ElevenLabsPort, baseUrl: string, toolSecret: string) {
  const secretId = await port.createSecret("toby_agent_tool_secret", `Bearer ${toolSecret}`);
  const toolIds: string[] = [];
  for (const cfg of buildToolConfigs(baseUrl, secretId)) toolIds.push(await port.createTool(cfg));
  return { secretId, toolIds };
}

function sharedIds(): { toolIds: string[]; secretId: string } {
  const env = getServerEnv();
  const ids = env.ELEVENLABS_TOOL_IDS?.split(",").map((s) => s.trim()).filter(Boolean) ?? [];
  if (ids.length === 0 || !env.ELEVENLABS_TOOL_SECRET_ID) {
    throw new Error("Faltan ELEVENLABS_TOOL_IDS y ELEVENLABS_TOOL_SECRET_ID: corre `pnpm elevenlabs:setup` primero.");
  }
  return { toolIds: ids, secretId: env.ELEVENLABS_TOOL_SECRET_ID };
}

/** Crea o actualiza el agente del negocio y guarda su ID. */
export async function provisionAgent(db: Db, port: ElevenLabsPort, businessId: string, opts: { prompt?: string } = {}) {
  const { data: b, error } = await db.from("businesses").select("*").eq("id", businessId).single();
  if (error || !b) throw new Error("Negocio no encontrado");
  const { toolIds, secretId } = sharedIds();
  const base = getServerEnv().APP_BASE_URL.replace(/\/$/, "");
  const body = buildAgentRequest(
    {
      id: b.id,
      name: b.name,
      vertical: b.vertical,
      timezone: b.timezone,
      voiceId: b.voice_id,
      audioRetentionDays: b.audio_retention_days,
      hasTransferPhone: !!b.transfer_phone_e164,
    },
    { prompt: opts.prompt ?? (await loadSystemPrompt()), toolIds, initWebhookUrl: `${base}/api/webhooks/elevenlabs/init`, secretId },
  );

  if (b.elevenlabs_agent_id && !b.elevenlabs_agent_id.startsWith("agent_demo")) {
    await port.updateAgent(b.elevenlabs_agent_id, body);
    return { agentId: b.elevenlabs_agent_id, created: false };
  }
  const agentId = await port.createAgent(body);
  const { error: upd } = await db.from("businesses").update({ elevenlabs_agent_id: agentId }).eq("id", businessId);
  if (upd) throw new Error(`No se pudo guardar el agente: ${upd.message}`);
  return { agentId, created: true };
}

/**
 * Asigna un número de Twilio YA COMPRADO al agente del negocio. Comprar
 * números cuesta dinero: no se automatiza (CLAUDE.md, sección 13).
 */
export async function assignPhoneNumber(db: Db, port: ElevenLabsPort, businessId: string, phoneE164: string) {
  const { data: b } = await db.from("businesses").select("id, name, elevenlabs_agent_id").eq("id", businessId).single();
  if (!b?.elevenlabs_agent_id) throw new Error("Primero crea el agente del negocio.");
  const phoneNumberId = await port.importTwilioNumber({ phoneNumber: phoneE164, label: `Toby · ${b.name}`, agentId: b.elevenlabs_agent_id });
  const { error } = await db.from("businesses").update({ phone_e164: phoneE164 }).eq("id", businessId);
  if (error) throw new Error(`No se pudo guardar el número: ${error.message}`);
  return { phoneNumberId };
}
