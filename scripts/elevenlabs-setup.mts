/**
 * Crea UNA vez, en tu cuenta de ElevenLabs, el secreto Bearer y las 7 webhook
 * tools compartidas, apuntando a APP_BASE_URL (tu dominio o un túnel).
 * No tiene costo. Imprime los IDs para poner en .env.local / Vercel.
 *
 *   pnpm elevenlabs:setup
 */
import { existsSync } from "node:fs";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const { createElevenLabsPort, setupSharedTools } = await import("../lib/elevenlabs/client");
const { requireServerEnv, getServerEnv } = await import("../lib/env.server");

const { AGENT_TOOL_SECRET } = requireServerEnv("AGENT_TOOL_SECRET", "ELEVENLABS_API_KEY");
const base = getServerEnv().APP_BASE_URL;
if (base.includes("localhost")) {
  console.error("APP_BASE_URL apunta a localhost: ElevenLabs no podrá llegar. Usa tu dominio o un túnel (cloudflared/ngrok).");
  process.exit(1);
}
const { secretId, toolIds } = await setupSharedTools(createElevenLabsPort(), base, AGENT_TOOL_SECRET);
console.log("\nListo. Agrega a tu entorno:\n");
console.log(`ELEVENLABS_TOOL_SECRET_ID=${secretId}`);
console.log(`ELEVENLABS_TOOL_IDS=${toolIds.join(",")}`);
