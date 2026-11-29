import { describe, expect, it } from "vitest";
import { z } from "zod";
import { TOOL_NAMES, toolSchemas } from "@/lib/tools/schemas";
import { buildToolConfigs } from "./tool-definitions";

describe("definiciones de tools para ElevenLabs", () => {
  const configs = buildToolConfigs("https://toby.example.com/", "sec_123");

  it("hay una definición por cada tool del backend", () => {
    expect(configs.map((c) => c.name).sort()).toEqual([...TOOL_NAMES].sort());
  });

  it.each(TOOL_NAMES)("%s: los parámetros coinciden con el esquema Zod", (name) => {
    const cfg = configs.find((c) => c.name === name)!;
    const shape = (toolSchemas[name] as z.ZodObject).shape as Record<string, z.ZodType>;
    const schemaKeys = Object.keys(shape).sort();
    expect(Object.keys(cfg.api_schema.request_body_schema.properties).sort()).toEqual(schemaKeys);
    for (const key of cfg.api_schema.request_body_schema.required) {
      expect(shape[key]?.safeParse(undefined).success, `${name}.${key} debería ser obligatorio`).toBe(false);
    }
    for (const [key, field] of Object.entries(shape)) {
      if (!field.safeParse(undefined).success) {
        expect(cfg.api_schema.request_body_schema.required, `${name}.${key} falta en required`).toContain(key);
      }
    }
  });

  it("los datos de contexto vienen de variables dinámicas, no del LLM", () => {
    for (const cfg of configs) {
      const props = cfg.api_schema.request_body_schema.properties;
      expect(props.business_id).toEqual({ type: "string", dynamic_variable: "business_id" });
      expect(props.caller_phone).toEqual({ type: "string", dynamic_variable: "system__caller_id" });
      expect(props.conversation_id).toEqual({ type: "string", dynamic_variable: "system__conversation_id" });
    }
  });

  it("URL, método, timeout y header secreto", () => {
    const cfg = configs[0]!;
    expect(cfg.api_schema.url).toBe(`https://toby.example.com/api/agent/tools/${cfg.name}`);
    expect(cfg.api_schema.method).toBe("POST");
    expect(cfg.api_schema.request_headers.Authorization).toEqual({ secret_id: "sec_123" });
    expect(cfg.response_timeout_secs).toBeLessThanOrEqual(5);
  });
});
