import { execSync } from "node:child_process";
import { defineConfig } from "vitest/config";

/** Pruebas contra Supabase LOCAL (`pnpm db:start && pnpm db:reset`). */
function localSupabaseEnv(): Record<string, string> {
  if (process.env.SUPABASE_TEST_URL) {
    return {
      NEXT_PUBLIC_SUPABASE_URL: process.env.SUPABASE_TEST_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.SUPABASE_TEST_ANON_KEY ?? "",
      SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_TEST_SERVICE_ROLE_KEY ?? "",
    };
  }
  const out = execSync("supabase status -o env", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  const vars = Object.fromEntries(
    out
      .split("\n")
      .map((l) => /^([A-Z_]+)="?(.*?)"?$/.exec(l.trim()))
      .filter((m): m is RegExpExecArray => m !== null)
      .map((m) => [m[1], m[2]]),
  );
  return {
    NEXT_PUBLIC_SUPABASE_URL: vars.API_URL ?? "",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: vars.ANON_KEY ?? "",
    SUPABASE_SERVICE_ROLE_KEY: vars.SERVICE_ROLE_KEY ?? "",
  };
}

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: { "server-only": new URL("./tests/stubs/server-only.ts", import.meta.url).pathname },
  },
  test: {
    environment: "node",
    include: ["tests/db/**/*.test.ts"],
    env: {
      ...localSupabaseEnv(),
      AGENT_TOOL_SECRET: "test-agent-tool-secret-0000000001",
      ELEVENLABS_WEBHOOK_SECRET: "test-elevenlabs-webhook-secret-001",
      CRON_SECRET: "test-cron-secret-00000000000000001",
      ELEVENLABS_TOOL_IDS: "tool_a,tool_b",
      ELEVENLABS_TOOL_SECRET_ID: "sec_test",
      APP_BASE_URL: "https://toby.example.com",
      TWILIO_AUTH_TOKEN: "test-twilio-auth-token",
      TWILIO_ACCOUNT_SID: "AC00000000000000000000000000000000",
    },
    testTimeout: 20_000,
    fileParallelism: false,
  },
});
