import { describe, expect, it } from "vitest";
import { buildAgentRequest, templateFor } from "./agent-config";
import { DYNAMIC_VARIABLE_NAMES } from "./dynamic-variables";

const business = {
  id: "10000000-0000-4000-a000-000000000001",
  name: "Barbería Don Chuy",
  vertical: "barberia",
  timezone: "America/Tijuana",
  voiceId: "voz_123",
  audioRetentionDays: 30,
  hasTransferPhone: true,
};

describe("buildAgentRequest", () => {
  const body = buildAgentRequest(business, { prompt: "PROMPT", toolIds: ["t1", "t2"], initWebhookUrl: "https://x/api/webhooks/elevenlabs/init", secretId: "s1" });
  const agent = body.conversationConfig.agent!;

  it("usa el saludo dinámico, español y el prompt", () => {
    expect(agent.firstMessage).toBe("{{greeting}}");
    expect(agent.language).toBe("es");
    expect(agent.prompt?.prompt).toBe("PROMPT");
    expect(agent.prompt?.temperature).toBe(0.3);
    expect(agent.prompt?.toolIds).toEqual(["t1", "t2"]);
  });

  it("define placeholders para todas las variables dinámicas", () => {
    const ph = (agent.dynamicVariables as { dynamicVariablePlaceholders: Record<string, string> }).dynamicVariablePlaceholders;
    expect(Object.keys(ph).sort()).toEqual([...DYNAMIC_VARIABLE_NAMES].sort());
    expect(ph.business_id).toBe(business.id);
  });

  it("transfiere al número de la variable {{transfer_phone}}", () => {
    const transfer = agent.prompt?.builtInTools?.transferToNumber;
    expect(transfer?.params).toMatchObject({
      systemToolType: "transfer_to_number",
      transfers: [{ transferDestination: { type: "phone_dynamic_variable", phoneNumber: "transfer_phone" } }],
    });
    const sinTransfer = buildAgentRequest({ ...business, hasTransferPhone: false }, { prompt: "", toolIds: [] });
    expect(sinTransfer.conversationConfig.agent?.prompt?.builtInTools?.transferToNumber).toBeUndefined();
  });

  it("voz, duración máxima, silencio, inglés, retención y webhook de inicio", () => {
    expect(body.conversationConfig.tts?.voiceId).toBe("voz_123");
    expect(body.conversationConfig.conversation?.maxDurationSeconds).toBe(600);
    expect(body.conversationConfig.turn?.turnTimeout).toBe(8);
    expect(body.conversationConfig.languagePresets?.en).toBeDefined();
    expect(body.platformSettings?.privacy?.retentionDays).toBe(30);
    expect(body.platformSettings?.overrides?.enableConversationInitiationClientDataFromWebhook).toBe(true);
    expect(body.platformSettings?.workspaceOverrides?.conversationInitiationClientDataWebhook?.url).toMatch(/\/init$/);
  });

  it("recolecta los 6 datos y 3 criterios de evaluación", () => {
    expect(Object.keys(body.platformSettings?.dataCollection ?? {}).sort()).toEqual(
      ["appointment_datetime", "complaint", "customer_name", "outcome", "service_requested", "wants_human"],
    );
    expect(body.platformSettings?.evaluation?.criteria).toHaveLength(3);
  });

  it("elige plantilla por giro", () => {
    expect(templateFor("peluqueria").vertical).toContain("barberia");
    expect(templateFor("spa").vertical).toContain("spa");
    expect(templateFor("desconocido").vertical).toContain("otro");
  });
});
