import { after, NextResponse, type NextRequest } from "next/server";
import { getServerEnv } from "@/lib/env.server";
import { notify } from "@/lib/notify";
import { clientIp, rateLimit, verifyBearer } from "@/lib/security";
import { createAdminClient } from "@/lib/supabase/admin";
import { runTool, type ToolEffects } from "@/lib/tools/handlers";
import { isToolName, toolSchemas } from "@/lib/tools/schemas";

/**
 * Server tools del agente de ElevenLabs (sección 6.4).
 * POST /api/agent/tools/<nombre>  ·  Authorization: Bearer <AGENT_TOOL_SECRET>
 * Docs: https://elevenlabs.io/docs/eleven-agents/customization/tools/webhook-tools
 */

const ERROR_SAY = "Perdón, tuve un problema para revisar eso. ¿Quieres que te tome un recado o te comunico con alguien?";

function json(body: unknown, status = 200, headers?: Record<string, string>) {
  return NextResponse.json(body, { status, headers });
}

function runEffects(businessId: string, effects?: ToolEffects) {
  if (!effects) return;
  const task = async () => {
    if (effects.bookingCreated) await notify.bookingCreated({ businessId, appointmentId: effects.bookingCreated });
    if (effects.bookingRescheduled) await notify.bookingRescheduled({ businessId, appointmentId: effects.bookingRescheduled });
    if (effects.bookingCancelled) await notify.bookingCancelled({ businessId, appointmentId: effects.bookingCancelled });
    if (effects.messageTaken) await notify.messageTaken({ businessId, messageId: effects.messageTaken });
  };
  try {
    after(task); // se ejecuta después de responder: no suma latencia a la llamada
  } catch {
    void task(); // fuera de un request de Next (pruebas, scripts)
  }
}

export async function POST(request: NextRequest, ctx: RouteContext<"/api/agent/tools/[tool]">) {
  const started = Date.now();
  const { tool } = await ctx.params;
  const env = getServerEnv();

  if (!verifyBearer(request.headers.get("authorization"), env.AGENT_TOOL_SECRET)) {
    return json({ error: "no_autorizado" }, 401);
  }
  if (!isToolName(tool)) return json({ error: "tool_desconocida" }, 404);

  const ip = rateLimit(`tools:ip:${clientIp(request.headers)}`, 120, 60_000);
  if (!ip.ok) return json({ error: "demasiadas_solicitudes" }, 429, { "Retry-After": String(ip.retryAfterS) });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "json_invalido" }, 400);
  }

  const parsed = toolSchemas[tool].safeParse(body);
  if (!parsed.success) {
    return json(
      {
        error: "parametros_invalidos",
        details: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`),
        say: "Perdón, me faltó un dato. ¿Me lo repites?",
      },
      400,
    );
  }

  const perBusiness = rateLimit(`tools:biz:${parsed.data.business_id}`, 300, 60_000);
  if (!perBusiness.ok) {
    return json({ error: "demasiadas_solicitudes", say: ERROR_SAY }, 429, { "Retry-After": String(perBusiness.retryAfterS) });
  }

  try {
    // Cada tool tiene su propio tipo de entrada; el parseo de arriba garantiza que coincide.
    const outcome = await runTool(tool, parsed.data as never, { db: createAdminClient() });
    if ("notFound" in outcome) return json({ error: "negocio_no_encontrado", say: ERROR_SAY }, 404);
    runEffects(parsed.data.business_id, outcome.effects);
    return json(outcome.result, 200, { "Server-Timing": `tool;dur=${Date.now() - started}` });
  } catch (err) {
    console.error(`[tools/${tool}]`, err);
    return json({ error: "error_interno", say: ERROR_SAY }, 500);
  }
}
