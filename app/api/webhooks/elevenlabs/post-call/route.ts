import { after, NextResponse, type NextRequest } from "next/server";
import { resolveBusinessId } from "@/lib/business-data";
import { extractBusinessIdHint, postCallSchema, savePostCall } from "@/lib/calls";
import { getServerEnv } from "@/lib/env.server";
import { notify } from "@/lib/notify";
import { verifyElevenLabsSignature } from "@/lib/security";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Webhook post-llamada de ElevenLabs.
 * 1) Verifica la firma HMAC ANTES de cualquier otra cosa (cuerpo crudo).
 * 2) Guarda la llamada de forma idempotente por conversation_id (ElevenLabs reintenta).
 * 3) Si hubo recado o queja, avisa al dueño.
 * Docs: https://elevenlabs.io/docs/eleven-agents/workflows/post-call-webhooks
 *       https://elevenlabs.io/docs/eleven-api/resources/webhooks (reintentos)
 */
export async function POST(request: NextRequest) {
  const raw = await request.text();
  const env = getServerEnv();
  const check = await verifyElevenLabsSignature(raw, request.headers.get("elevenlabs-signature"), env.ELEVENLABS_WEBHOOK_SECRET);
  if (!check.ok) return NextResponse.json({ error: "firma_invalida", reason: check.reason }, { status: 401 });

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "json_invalido" }, { status: 400 });
  }
  const parsed = postCallSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "payload_invalido" }, { status: 400 });
  const payload = parsed.data;

  // El audio no se guarda: la retención la maneja ElevenLabs (sección 9).
  if (payload.type === "post_call_audio") return NextResponse.json({ ok: true, ignored: "audio" });

  const db = createAdminClient();
  // Firmado por ElevenLabs: se puede confiar en la variable business_id que nosotros pusimos al inicio.
  const hint = extractBusinessIdHint(payload);
  const businessId =
    (await resolveBusinessId(db, { agentId: payload.data.agent_id })) ??
    (hint ? (await db.from("businesses").select("id").eq("id", hint).maybeSingle()).data?.id ?? null : null);
  if (!businessId) {
    console.warn("[post-call] negocio no encontrado", payload.data.agent_id);
    return NextResponse.json({ ok: true, ignored: "negocio_desconocido" }); // 200: no reintentar
  }

  if (payload.type === "call_initiation_failure") {
    await db.from("calls").upsert(
      { business_id: businessId, conversation_id: payload.data.conversation_id, agent_id: payload.data.agent_id ?? null, outcome: "abandoned", termination_reason: payload.data.failure_reason ?? "initiation_failure" },
      { onConflict: "conversation_id" },
    );
    return NextResponse.json({ ok: true });
  }
  if (payload.type !== "post_call_transcription") return NextResponse.json({ ok: true, ignored: payload.type });

  try {
    const saved = await savePostCall(db, businessId, payload);
    if (saved.created || saved.outcome === "message" || saved.complaint) {
      const alert = async () => {
        if (saved.outcome === "message" || saved.complaint) await notify.callAlert({ businessId, callId: saved.callId });
      };
      try {
        after(alert);
      } catch {
        void alert();
      }
    }
    return NextResponse.json({ ok: true, call_id: saved.callId, outcome: saved.outcome });
  } catch (err) {
    console.error("[post-call]", err);
    return NextResponse.json({ error: "error_interno" }, { status: 500 }); // 5xx → ElevenLabs reintenta
  }
}
