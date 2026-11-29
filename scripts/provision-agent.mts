/**
 * Crea o actualiza el agente de ElevenLabs de un negocio.
 *   pnpm elevenlabs:provision <business_id>
 */
import { existsSync } from "node:fs";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const businessId = process.argv.slice(2).find((a) => !a.startsWith("--"));
if (!businessId) {
  console.error("Uso: pnpm elevenlabs:provision <business_id>");
  process.exit(1);
}
const { createElevenLabsPort, provisionAgent } = await import("../lib/elevenlabs/client");
const { createAdminClient } = await import("../lib/supabase/admin");
const r = await provisionAgent(createAdminClient(), createElevenLabsPort(), businessId);
console.log(r.created ? `Agente creado: ${r.agentId}` : `Agente actualizado: ${r.agentId}`);
