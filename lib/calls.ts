import "server-only";
import { z } from "zod";
import type { Db } from "@/lib/business-data";
import { normalizePhone } from "@/lib/phone";
import type { Json } from "@/types/database";

/**
 * Registro de llamadas a partir de los webhooks de ElevenLabs.
 * Forma del payload: https://elevenlabs.io/docs/eleven-agents/workflows/post-call-webhooks
 */

export const OUTCOMES = ["booked", "rescheduled", "cancelled", "info", "message", "transferred", "abandoned", "spam"] as const;
export type Outcome = (typeof OUTCOMES)[number];

const dcValue = z.object({ value: z.unknown().optional() }).passthrough();

export const postCallSchema = z.object({
  type: z.string(),
  event_timestamp: z.number().optional(),
  data: z
    .object({
      agent_id: z.string().optional(),
      conversation_id: z.string(),
      status: z.string().optional(),
      transcript: z
        .array(
          z
            .object({
              role: z.string(),
              message: z.string().nullable().optional(),
              time_in_call_secs: z.number().nullable().optional(),
              tool_calls: z.unknown().optional(),
              tool_results: z.unknown().optional(),
            })
            .passthrough(),
        )
        .optional(),
      metadata: z
        .object({
          start_time_unix_secs: z.number().optional(),
          call_duration_secs: z.number().optional(),
          cost: z.number().optional(),
          termination_reason: z.string().optional(),
          phone_call: z.record(z.string(), z.unknown()).nullable().optional(),
          main_language: z.string().optional(),
        })
        .passthrough()
        .optional(),
      analysis: z
        .object({
          evaluation_criteria_results: z.record(z.string(), z.unknown()).optional(),
          data_collection_results: z.record(z.string(), dcValue).optional(),
          call_successful: z.string().optional(),
          transcript_summary: z.string().nullable().optional(),
        })
        .passthrough()
        .nullable()
        .optional(),
      conversation_initiation_client_data: z
        .object({ dynamic_variables: z.record(z.string(), z.unknown()).optional() })
        .passthrough()
        .nullable()
        .optional(),
      failure_reason: z.string().optional(),
    })
    .passthrough(),
});

export type PostCallPayload = z.infer<typeof postCallSchema>;

function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

function bool(v: unknown): boolean | null {
  if (typeof v === "boolean") return v;
  if (v === "true") return true;
  if (v === "false") return false;
  return null;
}

/** Deriva el resultado de la llamada; si el LLM no lo extrajo, lo infiere. */
export function deriveOutcome(p: PostCallPayload, hasAppointment: boolean, hasMessage: boolean): Outcome {
  const dc = p.data.analysis?.data_collection_results ?? {};
  const raw = str(dc.outcome?.value)?.toLowerCase();
  if (raw && (OUTCOMES as readonly string[]).includes(raw)) return raw as Outcome;
  const reason = p.data.metadata?.termination_reason?.toLowerCase() ?? "";
  if (reason.includes("transfer")) return "transferred";
  if (hasAppointment) return "booked";
  if (hasMessage) return "message";
  if ((p.data.metadata?.call_duration_secs ?? 0) < 8) return "abandoned";
  return "info";
}

export function extractCaller(p: PostCallPayload): string | null {
  const dv = p.data.conversation_initiation_client_data?.dynamic_variables ?? {};
  const phone = p.data.metadata?.phone_call ?? {};
  return normalizePhone(
    str(dv.system__caller_id) ?? str(dv.caller_phone) ?? str((phone as Record<string, unknown>).external_number),
  );
}

export function extractBusinessIdHint(p: PostCallPayload): string | null {
  const v = str(p.data.conversation_initiation_client_data?.dynamic_variables?.business_id);
  return v && /^[0-9a-f-]{36}$/i.test(v) ? v : null;
}

export type SavedCall = { callId: string; businessId: string; outcome: Outcome; complaint: boolean; created: boolean };

export async function savePostCall(db: Db, businessId: string, p: PostCallPayload): Promise<SavedCall> {
  const d = p.data;
  const dc = d.analysis?.data_collection_results ?? {};
  const caller = extractCaller(p);

  const [{ data: appt }, { data: msg }, { data: existing }] = await Promise.all([
    db.from("appointments").select("id, customer_id").eq("business_id", businessId).eq("conversation_id", d.conversation_id)
      .order("created_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("messages_taken").select("id").eq("business_id", businessId).eq("conversation_id", d.conversation_id).limit(1).maybeSingle(),
    db.from("calls").select("id, event_timestamp").eq("conversation_id", d.conversation_id).maybeSingle(),
  ]);

  let customerId = appt?.customer_id ?? null;
  if (!customerId && caller) {
    const { data: c } = await db.from("customers").select("id").eq("business_id", businessId).eq("phone_e164", caller).maybeSingle();
    customerId = c?.id ?? null;
  }

  const outcome = deriveOutcome(p, !!appt, !!msg);
  const complaint = bool(dc.complaint?.value) ?? false;
  const row = {
    business_id: businessId,
    conversation_id: d.conversation_id,
    agent_id: d.agent_id ?? null,
    caller_e164: caller,
    started_at: d.metadata?.start_time_unix_secs ? new Date(d.metadata.start_time_unix_secs * 1000).toISOString() : null,
    duration_s: d.metadata?.call_duration_secs !== undefined ? Math.round(d.metadata.call_duration_secs) : null,
    outcome,
    summary: d.analysis?.transcript_summary ?? null,
    transcript: (d.transcript ?? []).map((t) => ({
      role: t.role,
      message: t.message ?? "",
      time_in_call_secs: t.time_in_call_secs ?? null,
      ...(t.tool_calls ? { tool_calls: t.tool_calls as Json } : {}),
    })),
    cost_credits: d.metadata?.cost !== undefined ? Math.round(d.metadata.cost) : null,
    termination_reason: d.metadata?.termination_reason ?? null,
    language: d.metadata?.main_language ?? null,
    call_successful: d.analysis?.call_successful ?? null,
    data_collection: dc as Json,
    evaluation: (d.analysis?.evaluation_criteria_results ?? null) as Json,
    wants_human: bool(dc.wants_human?.value),
    complaint,
    appointment_id: appt?.id ?? null,
    customer_id: customerId,
    event_timestamp: p.event_timestamp ?? null,
  };

  const { data, error } = await db.from("calls").upsert(row, { onConflict: "conversation_id" }).select("id").single();
  if (error) throw new Error(`No se pudo guardar la llamada: ${error.message}`);

  if (msg && !existing) await db.from("messages_taken").update({ call_id: data.id }).eq("id", msg.id);

  // Datos del cliente: nombre si no lo teníamos y la visita.
  const name = str(dc.customer_name?.value);
  if (customerId && name) {
    await db.from("customers").update({ name }).eq("id", customerId).is("name", null);
  }

  return { callId: data.id, businessId, outcome, complaint, created: !existing };
}
