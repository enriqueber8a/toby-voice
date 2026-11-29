import { describe, expect, it } from "vitest";
import { parsePublicEnv, parseServerEnv } from "./env";

const base = {
  NEXT_PUBLIC_SUPABASE_URL: "https://ejemplo.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
  SUPABASE_SERVICE_ROLE_KEY: "service",
};
const secret = "x".repeat(32);

describe("env", () => {
  it("arranca en desarrollo solo con Supabase", () => {
    const env = parseServerEnv(base);
    expect(env.APP_BASE_URL).toBe("http://localhost:3000");
    expect(env.ELEVENLABS_API_KEY).toBeUndefined();
  });

  it("trata cadenas vacías como ausentes", () => {
    expect(parseServerEnv({ ...base, TWILIO_AUTH_TOKEN: "  " }).TWILIO_AUTH_TOKEN).toBeUndefined();
  });

  it("exige los secretos en producción", () => {
    expect(() => parseServerEnv({ ...base, NODE_ENV: "production" })).toThrow(/AGENT_TOOL_SECRET/);
    expect(() =>
      parseServerEnv({ ...base, NODE_ENV: "production", AGENT_TOOL_SECRET: "corto", ELEVENLABS_WEBHOOK_SECRET: secret, CRON_SECRET: secret }),
    ).toThrow(/mínimo 24/);
  });

  it("acepta producción con todos los secretos", () => {
    const env = parseServerEnv({
      ...base,
      NODE_ENV: "production",
      AGENT_TOOL_SECRET: secret,
      ELEVENLABS_WEBHOOK_SECRET: secret,
      CRON_SECRET: secret,
    });
    expect(env.NODE_ENV).toBe("production");
  });

  it("falla con mensaje claro si falta la anon key", () => {
    expect(() => parsePublicEnv({ NEXT_PUBLIC_SUPABASE_URL: base.NEXT_PUBLIC_SUPABASE_URL })).toThrow(
      /NEXT_PUBLIC_SUPABASE_ANON_KEY/,
    );
  });
});
