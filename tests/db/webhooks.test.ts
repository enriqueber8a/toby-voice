import { NextRequest } from "next/server";
import { afterAll, describe, expect, it } from "vitest";
import { POST as init } from "@/app/api/webhooks/elevenlabs/init/route";
import { POST as postCall } from "@/app/api/webhooks/elevenlabs/post-call/route";
import { signElevenLabs } from "@/lib/security";
import { ids, serviceClient } from "./helpers";

const db = serviceClient();
const TOOL_SECRET = process.env.AGENT_TOOL_SECRET!;
const WH_SECRET = process.env.ELEVENLABS_WEBHOOK_SECRET!;
const conv = (s: string) => `test-wh-${Date.now()}-${s}`;

afterAll(async () => {
  await db.from("calls").delete().like("conversation_id", "test-wh-%");
  await db.from("appointments").delete().like("conversation_id", "test-wh-%");
});

async function callInit(body: unknown, auth = `Bearer ${TOOL_SECRET}`) {
  const req = new NextRequest("http://localhost/api/webhooks/elevenlabs/init", {
    method: "POST", headers: { authorization: auth, "content-type": "application/json" }, body: JSON.stringify(body),
  });
  const t = performance.now();
  const res = await init(req);
  return { status: res.status, body: await res.json(), ms: performance.now() - t };
}

async function callPost(payload: unknown, opts: { secret?: string; t?: number; tamper?: boolean } = {}) {
  const raw = JSON.stringify(payload);
  const t = String(opts.t ?? Math.floor(Date.now() / 1000));
  const sig = await signElevenLabs(raw, t, opts.secret ?? WH_SECRET);
  const req = new NextRequest("http://localhost/api/webhooks/elevenlabs/post-call", {
    method: "POST",
    headers: { "elevenlabs-signature": `t=${t},${sig}`, "content-type": "application/json" },
    body: opts.tamper ? raw.replace("Toby", "Tob1") : raw,
  });
  const res = await postCall(req);
  return { status: res.status, body: await res.json() };
}

const transcription = (conversationId: string, extra: Record<string, unknown> = {}) => ({
  type: "post_call_transcription",
  event_timestamp: Math.floor(Date.now() / 1000),
  data: {
    agent_id: "agent_demo_donchuy",
    conversation_id: conversationId,
    status: "done",
    transcript: [
      { role: "agent", message: "¡Hola Ricardo! Te atiende Toby.", time_in_call_secs: 0 },
      { role: "user", message: "Quiero saber el precio del fade.", time_in_call_secs: 3 },
    ],
    metadata: { start_time_unix_secs: Math.floor(Date.now() / 1000) - 60, call_duration_secs: 42, cost: 120, termination_reason: "end_call tool" },
    analysis: {
      call_successful: "success",
      transcript_summary: "Preguntó el precio del fade.",
      data_collection_results: { outcome: { value: "info" }, wants_human: { value: false }, complaint: { value: false } },
      evaluation_criteria_results: { no_invento: { result: "success" } },
    },
    conversation_initiation_client_data: { dynamic_variables: { business_id: ids.chuy, system__caller_id: "+526641110001" } },
    ...extra,
  },
});

describe("webhook de inicio", () => {
  it("rechaza sin secreto", async () => {
    expect((await callInit({}, "Bearer malo")).status).toBe(401);
  });

  it("resuelve el negocio por número llamado y reconoce al cliente recurrente (< 500 ms)", async () => {
    await callInit({ called_number: "+526640000001" }); // calienta el caché
    const r = await callInit({ caller_id: "+526641110001", called_number: "+526640000001", agent_id: "agent_demo_donchuy", call_sid: "CA1", conversation_id: conv("init") });
    expect(r.status).toBe(200);
    expect(r.ms).toBeLessThan(500);
    expect(r.body.type).toBe("conversation_initiation_client_data");
    const v = r.body.dynamic_variables;
    expect(v.business_id).toBe(ids.chuy);
    expect(v.business_name).toBe("Barbería Don Chuy");
    expect(v.customer_name).toBe("Ricardo Pérez");
    expect(v.greeting).toMatch(/^¡Hola, Ricardo!/);
    expect(v.services_list).toMatch(/Fade \/ degradado \(45 min, doscientos cincuenta pesos\)/);
    expect(v.transfer_phone).toBe("+526649990001");
    expect(v.recording_notice).toMatch(/grabada/);
  });

  it("cliente nuevo: nombre vacío y saludo del negocio", async () => {
    const r = await callInit({ caller_id: "+526649876543", called_number: "+526640000001" });
    expect(r.body.dynamic_variables.customer_name).toBe("");
    expect(r.body.dynamic_variables.greeting).toMatch(/Gracias por llamar a Barbería Don Chuy/);
  });

  it("número desconocido: responde igual (para no tumbar la llamada) con variables vacías", async () => {
    const r = await callInit({ caller_id: "+526649876543", called_number: "+15550000000" });
    expect(r.status).toBe(200);
    expect(r.body.dynamic_variables.business_id).toBe("");
  });
});

describe("webhook post-llamada", () => {
  it("rechaza firma inválida, otro secreto o timestamp viejo", async () => {
    const p = transcription(conv("bad"));
    expect((await callPost(p, { tamper: true })).status).toBe(401);
    expect((await callPost(p, { secret: "otro" })).status).toBe(401);
    expect((await callPost(p, { t: Math.floor(Date.now() / 1000) - 3600 })).status).toBe(401);
    const { data } = await db.from("calls").select("id").eq("conversation_id", p.data.conversation_id);
    expect(data).toEqual([]);
  });

  it("guarda la llamada y es idempotente", async () => {
    const p = transcription(conv("ok"));
    const a = await callPost(p);
    const b = await callPost(p);
    expect(a.status).toBe(200);
    expect(b.body.call_id).toBe(a.body.call_id);
    const { data } = await db.from("calls").select("*").eq("conversation_id", p.data.conversation_id);
    expect(data).toHaveLength(1);
    expect(data![0]).toMatchObject({
      business_id: ids.chuy, outcome: "info", duration_s: 42, cost_credits: 120, caller_e164: "+526641110001",
      summary: "Preguntó el precio del fade.", customer_id: ids.customers.ricardo, wants_human: false, complaint: false,
    });
    expect((data![0]!.transcript as unknown[]).length).toBe(2);
  });

  it("vincula la cita creada en la llamada y deduce 'booked'", async () => {
    const c = conv("booked");
    const start = new Date(Date.now() + 40 * 86_400_000);
    start.setUTCHours(19, 0, 0, 0);
    await db.from("appointments").insert({
      business_id: ids.chuy, customer_id: ids.customers.ricardo, staff_id: ids.staff.chuy, service_id: ids.services.corte,
      starts_at: start.toISOString(), ends_at: new Date(start.getTime() + 30 * 60_000).toISOString(),
      blocked_until: new Date(start.getTime() + 35 * 60_000).toISOString(), conversation_id: c,
    });
    const p = transcription(c);
    p.data.analysis.data_collection_results = { outcome: { value: "" }, wants_human: { value: false }, complaint: { value: false } };
    const r = await callPost(p);
    expect(r.body.outcome).toBe("booked");
    const { data } = await db.from("calls").select("appointment_id").eq("conversation_id", c).single();
    expect(data?.appointment_id).toBeTruthy();
  });

  it("ignora audio y agentes desconocidos sin fallar (200)", async () => {
    expect((await callPost({ type: "post_call_audio", data: { conversation_id: conv("a"), full_audio: "AAAA" } })).body.ignored).toBe("audio");
    const p = transcription(conv("unk"), { agent_id: "agent_desconocido", conversation_initiation_client_data: { dynamic_variables: {} } });
    expect((await callPost(p)).body.ignored).toBe("negocio_desconocido");
  });
});
