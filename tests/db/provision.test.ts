import { afterAll, describe, expect, it } from "vitest";
import { assignPhoneNumber, provisionAgent, type ElevenLabsPort } from "@/lib/elevenlabs/client";
import { ids, serviceClient } from "./helpers";

const db = serviceClient();

function fakePort() {
  const calls: { method: string; args: unknown[] }[] = [];
  const port: ElevenLabsPort = {
    createSecret: async (...args) => (calls.push({ method: "createSecret", args }), "sec_1"),
    createTool: async (...args) => (calls.push({ method: "createTool", args }), `tool_${calls.length}`),
    createAgent: async (...args) => (calls.push({ method: "createAgent", args }), "agent_nuevo_123"),
    updateAgent: async (...args) => void calls.push({ method: "updateAgent", args }),
    importTwilioNumber: async (...args) => (calls.push({ method: "importTwilioNumber", args }), "pn_1"),
  };
  return { port, calls };
}

afterAll(async () => {
  await db.from("businesses").update({ elevenlabs_agent_id: "agent_demo_luz", phone_e164: "+525500000002" }).eq("id", ids.luz);
});

describe("provisión de agente (con ElevenLabs simulado)", () => {
  it("crea el agente con las tools compartidas y guarda el ID", async () => {
    const { port, calls } = fakePort();
    const r = await provisionAgent(db, port, ids.luz, { prompt: "PROMPT" });
    expect(r).toEqual({ agentId: "agent_nuevo_123", created: true });
    const body = calls.find((c) => c.method === "createAgent")!.args[0] as { conversationConfig: { agent: { prompt: { toolIds: string[] } } }; name: string };
    expect(body.conversationConfig.agent.prompt.toolIds).toEqual(["tool_a", "tool_b"]);
    expect(body.name).toBe("Toby · Estética Luz");
    const { data } = await db.from("businesses").select("elevenlabs_agent_id").eq("id", ids.luz).single();
    expect(data?.elevenlabs_agent_id).toBe("agent_nuevo_123");
  });

  it("si ya existe, lo actualiza en vez de crear otro", async () => {
    const { port, calls } = fakePort();
    const r = await provisionAgent(db, port, ids.luz, { prompt: "PROMPT v2" });
    expect(r.created).toBe(false);
    expect(calls.map((c) => c.method)).toEqual(["updateAgent"]);
  });

  it("asigna un número ya comprado al agente", async () => {
    const { port, calls } = fakePort();
    await assignPhoneNumber(db, port, ids.luz, "+525512345678");
    expect(calls[0]).toMatchObject({ method: "importTwilioNumber", args: [{ phoneNumber: "+525512345678", agentId: "agent_nuevo_123" }] });
    const { data } = await db.from("businesses").select("phone_e164").eq("id", ids.luz).single();
    expect(data?.phone_e164).toBe("+525512345678");
  });
});
