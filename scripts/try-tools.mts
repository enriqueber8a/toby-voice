/**
 * Prueba las server tools contra un servidor local o un túnel.
 *
 *   pnpm dev                       # en otra terminal
 *   pnpm tools:try                 # usa APP_BASE_URL y AGENT_TOOL_SECRET de .env.local
 *   pnpm tools:try https://xxxx.trycloudflare.com   # a través de un túnel
 *
 * Para que ElevenLabs llegue a tu máquina: `cloudflared tunnel --url http://localhost:3000`
 * (o `ngrok http 3000`) y usa esa URL en las tools del agente.
 */
import { existsSync } from "node:fs";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const positional = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const base = positional[0] ?? process.env.APP_BASE_URL ?? "http://localhost:3000";
const secret = process.env.AGENT_TOOL_SECRET;
if (!secret) {
  console.error("Falta AGENT_TOOL_SECRET en .env.local");
  process.exit(1);
}

const BUSINESS = "10000000-0000-4000-a000-000000000001"; // Barbería Don Chuy (seed)
const caller = "+526641110001"; // Ricardo (cliente recurrente del seed)
const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
const ctx = { business_id: BUSINESS, caller_phone: caller, conversation_id: `try-${Date.now()}` };

async function call(tool: string, body: Record<string, unknown>) {
  const t = performance.now();
  const res = await fetch(`${base}/api/agent/tools/${tool}`, {
    method: "POST",
    headers: { authorization: `Bearer ${secret}`, "content-type": "application/json" },
    body: JSON.stringify({ ...ctx, ...body }),
  });
  const ms = Math.round(performance.now() - t);
  const json = (await res.json()) as Record<string, unknown>;
  const flag = ms < 1500 ? "✓" : "⚠ lenta";
  console.log(`\n${flag} ${tool} · ${res.status} · ${ms} ms`);
  console.log(JSON.stringify(json, null, 2).slice(0, 1200));
  return json;
}

const avail = await call("check_availability", { service: "un fade", date_from: tomorrow, part_of_day: "tarde" });
await call("get_business_info", { topic: "precios" });
await call("find_booking", {});
const slots = (avail.slots as { start: string; staff_id: string }[] | undefined) ?? [];
if (slots[0] && process.argv.includes("--reservar")) {
  const booked = await call("create_booking", {
    service_id: avail.service_id,
    staff_id: slots[0].staff_id,
    start: slots[0].start,
    customer_name: "Ricardo Pérez",
  });
  if (booked.appointment_id) await call("cancel_booking", { appointment_id: booked.appointment_id, reason: "prueba" });
} else {
  console.log("\n(Agrega --reservar para crear y cancelar una cita de prueba.)");
}
