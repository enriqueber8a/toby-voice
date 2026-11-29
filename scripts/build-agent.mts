/**
 * Genera la configuración "agents as code" para el CLI de ElevenLabs
 * (https://elevenlabs.io/docs/eleven-agents/operate/cli) a partir de las
 * plantillas, para revisar diffs en el repo o hacer `elevenlabs agents push`.
 *
 *   pnpm elevenlabs:build [vertical] [business_id]
 *
 * Escribe agents/agent_configs/toby-<vertical>.json y agents/tool_configs/<tool>.json.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const [vertical = "barberia", businessId = "10000000-0000-4000-a000-000000000001"] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const { buildAgentRequest } = await import("../lib/elevenlabs/agent-config");
const { buildToolConfigs } = await import("../lib/elevenlabs/tool-definitions");

const base = process.env.APP_BASE_URL ?? "https://TU-DOMINIO";
const prompt = (await readFile(path.join("agents", "prompts", "system_prompt.es.md"), "utf8")).trim();

const tools = buildToolConfigs(base, "<ELEVENLABS_TOOL_SECRET_ID>");
await mkdir("agents/tool_configs", { recursive: true });
for (const t of tools) await writeFile(`agents/tool_configs/${t.name}.json`, `${JSON.stringify(t, null, 2)}\n`);

const body = buildAgentRequest(
  { id: businessId, name: "Barbería Don Chuy", vertical, timezone: "America/Tijuana", voiceId: null, audioRetentionDays: 30, hasTransferPhone: true },
  { prompt, toolIds: tools.map((t) => `<id de ${t.name}>`) },
);

// El SDK usa camelCase; el CLI/API usa snake_case.
const snake = (k: string) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const PRESERVE = new Set(["dynamic_variable_placeholders", "data_collection", "language_presets"]);
function toSnake(v: unknown, preserveKeys = false): unknown {
  if (Array.isArray(v)) return v.map((x) => toSnake(x));
  if (v && typeof v === "object") {
    return Object.fromEntries(
      Object.entries(v as Record<string, unknown>)
        .filter(([, val]) => val !== undefined)
        .map(([k, val]) => {
          const key = preserveKeys ? k : snake(k);
          return [key, toSnake(val, PRESERVE.has(key))];
        }),
    );
  }
  return v;
}
await mkdir("agents/agent_configs", { recursive: true });
const file = `agents/agent_configs/toby-${vertical}.json`;
await writeFile(file, `${JSON.stringify(toSnake(body), null, 2)}\n`);
console.log(`Escrito ${file} y ${tools.length} tools en agents/tool_configs/`);
