import { after, NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { loadBusinessContext, resolveBusinessId } from "@/lib/business-data";
import { buildDynamicVariables, DYNAMIC_VARIABLE_NAMES } from "@/lib/elevenlabs/dynamic-variables";
import { getServerEnv } from "@/lib/env.server";
import { normalizePhone } from "@/lib/phone";
import { verifyBearer } from "@/lib/security";
import { cachedMonthUsage, serviceMode } from "@/lib/usage";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Webhook de inicio de conversación (llamadas entrantes por Twilio).
 * Debe responder rápido (< 500 ms): corre mientras Twilio marca.
 * Docs: https://elevenlabs.io/docs/eleven-agents/customization/personalization/twilio-personalization
 * Auth: header `Authorization: Bearer <AGENT_TOOL_SECRET>` configurado en ElevenLabs.
 */

const bodySchema = z.object({
  caller_id: z.string().max(64).optional(),
  agent_id: z.string().max(128).optional(),
  called_number: z.string().max(64).optional(),
  call_sid: z.string().max(128).optional(),
  conversation_id: z.string().max(128).optional(),
});

function fallbackVariables(callerPhone: string) {
  const vars = Object.fromEntries(DYNAMIC_VARIABLE_NAMES.map((k) => [k, ""])) as Record<string, string>;
  vars.business_name = "el negocio";
  vars.greeting = "¡Hola! Gracias por llamar, te atiende Toby. ¿En qué te puedo ayudar?";
  vars.caller_phone = callerPhone;
  return vars;
}

export async function POST(request: NextRequest) {
  const env = getServerEnv();
  if (!verifyBearer(request.headers.get("authorization"), env.AGENT_TOOL_SECRET)) {
    return NextResponse.json({ error: "no_autorizado" }, { status: 401 });
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "parametros_invalidos" }, { status: 400 });
  const body = parsed.data;
  const caller = normalizePhone(body.caller_id) ?? "";
  const called = normalizePhone(body.called_number);
  const now = new Date();
  const db = createAdminClient();

  const businessId = await resolveBusinessId(db, { calledNumber: called, agentId: body.agent_id });
  if (!businessId) {
    console.warn("[init] negocio no encontrado", { called, agent: body.agent_id });
    return NextResponse.json({ type: "conversation_initiation_client_data", dynamic_variables: fallbackVariables(caller) });
  }

  const [ctx, customerRes] = await Promise.all([
    loadBusinessContext(db, businessId),
    caller
      ? db.from("customers").select("id, name").eq("business_id", businessId).eq("phone_e164", caller).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const customer = customerRes.data;

  let lastService: string | null = null;
  if (customer) {
    const { data } = await db
      .from("appointments")
      .select("services(name)")
      .eq("business_id", businessId)
      .eq("customer_id", customer.id)
      .lte("starts_at", now.toISOString())
      .order("starts_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    lastService = data?.services?.name ?? null;
  }

  const usage = await cachedMonthUsage(db, ctx.business).catch(() => null);
  const dynamic_variables = buildDynamicVariables(ctx, {
    now,
    callerPhone: caller,
    customer: customer ? { name: customer.name, lastService } : null,
    serviceMode: usage ? serviceMode(usage) : "normal",
  });

  // Registrar el inicio de la llamada sin retrasar la respuesta.
  if (body.conversation_id) {
    const conversationId = body.conversation_id;
    const record = async () => {
      await db.from("calls").upsert(
        {
          business_id: businessId,
          conversation_id: conversationId,
          agent_id: body.agent_id ?? null,
          caller_e164: caller || null,
          called_e164: called,
          started_at: now.toISOString(),
          customer_id: customer?.id ?? null,
        },
        { onConflict: "conversation_id", ignoreDuplicates: true },
      );
    };
    try {
      after(record);
    } catch {
      void record();
    }
  }

  return NextResponse.json({ type: "conversation_initiation_client_data", dynamic_variables });
}
