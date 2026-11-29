import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST } from "@/app/api/agent/tools/[tool]/route";
import { invalidateBusinessCache } from "@/lib/business-data";
import { resetRateLimits } from "@/lib/security";
import { cleanupTestAppointments, ids, serviceClient, testWednesday, TEST_TAG } from "./helpers";

const SECRET = process.env.AGENT_TOOL_SECRET!;
let day: string;

async function call(tool: string, body: unknown, auth = `Bearer ${SECRET}`) {
  const req = new NextRequest(`http://localhost/api/agent/tools/${tool}`, {
    method: "POST",
    headers: { authorization: auth, "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  const started = performance.now();
  const res = await POST(req, { params: Promise.resolve({ tool }) });
  const ms = performance.now() - started;
  return { status: res.status, body: (await res.json()) as Record<string, unknown> & { say?: string }, ms };
}

const ctx = (extra: Record<string, unknown> = {}) => ({
  business_id: ids.chuy,
  caller_phone: `+52664${Math.floor(1_000_000 + Math.random() * 8_999_999)}`,
  conversation_id: `${TEST_TAG}-${Math.random().toString(36).slice(2)}`,
  ...extra,
});

beforeAll(() => {
  day = testWednesday();
  invalidateBusinessCache(ids.chuy);
  resetRateLimits();
});
afterAll(async () => {
  await cleanupTestAppointments();
  await serviceClient().from("messages_taken").delete().like("conversation_id", "test-%");
});

describe("autenticación y validación", () => {
  it("sin Bearer → 401", async () => {
    expect((await call("check_availability", ctx(), "")).status).toBe(401);
    expect((await call("check_availability", ctx(), "Bearer otro")).status).toBe(401);
  });
  it("tool desconocida → 404", async () => {
    expect((await call("borrar_todo", ctx())).status).toBe(404);
  });
  it("JSON inválido → 400", async () => {
    expect((await call("check_availability", "{no json")).status).toBe(400);
  });
  it("parámetros faltantes → 400 con say", async () => {
    const r = await call("check_availability", ctx());
    expect(r.status).toBe(400);
    expect(r.body.say).toBeTruthy();
  });
  it("business_id que no existe → 404", async () => {
    const r = await call("get_business_info", ctx({ business_id: "10000000-0000-4000-a000-000000000099", topic: "precios" }));
    expect(r.status).toBe(404);
  });
  it("agent_id de otro negocio → 404", async () => {
    const r = await call("get_business_info", ctx({ agent_id: "agent_demo_luz", topic: "precios" }));
    expect(r.status).toBe(404);
  });
});

describe("flujo completo por las tools", () => {
  it("check_availability → create_booking → find → reschedule → cancel, cada una < 1.5 s", async () => {
    const caller = ctx();

    const avail = await call("check_availability", { ...caller, service: "un fade", date_from: day, part_of_day: "tarde" });
    expect(avail.status).toBe(200);
    expect(avail.ms).toBeLessThan(1500);
    expect(avail.body.service_name).toBe("Fade / degradado");
    expect(avail.body.price_mxn).toBe(250);
    expect(avail.body.say).toMatch(/doscientos cincuenta pesos/);
    const slots = avail.body.slots as { start: string; staff_id: string }[];
    expect(slots.length).toBeGreaterThan(0);
    expect(slots[0]!.start).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00-0[78]:00$/);

    const booked = await call("create_booking", {
      ...caller, service_id: avail.body.service_id, staff_id: slots[0]!.staff_id, start: slots[0]!.start, customer_name: "Pedro Prueba",
    });
    expect(booked.ms).toBeLessThan(1500);
    expect(booked.body).toMatchObject({ ok: true });
    expect(booked.body.say).toMatch(/Listo, Pedro/);

    const again = await call("create_booking", {
      ...ctx(), service_id: avail.body.service_id, staff_id: slots[0]!.staff_id, start: slots[0]!.start, customer_name: "Otro",
    });
    expect(again.body).toMatchObject({ ok: false, reason: "slot_taken" });
    expect((again.body.alternatives as unknown[]).length).toBeGreaterThan(0);

    const found = await call("find_booking", caller);
    const appts = found.body.appointments as { id: string }[];
    expect(appts.map((a) => a.id)).toEqual([booked.body.appointment_id]);

    // Otro número no puede tocar esa cita
    const stranger = await call("cancel_booking", { ...ctx(), appointment_id: booked.body.appointment_id });
    expect(stranger.body.ok).toBe(false);

    const next = slots[1] ?? slots[0]!;
    const moved = await call("reschedule_booking", { ...caller, appointment_id: booked.body.appointment_id, new_start: next.start });
    expect(moved.body.ok).toBe(true);

    const cancelled = await call("cancel_booking", { ...caller, appointment_id: booked.body.appointment_id, reason: "Cambio de planes" });
    expect(cancelled.body.ok).toBe(true);
    expect(cancelled.body.say).toMatch(/política/);
  });

  it("un servicio que no existe no se inventa", async () => {
    const r = await call("check_availability", { ...ctx(), service: "uñas de gel", date_from: day });
    expect(r.body.error).toBe("servicio_no_encontrado");
    expect(r.body.say).toMatch(/No manejamos ese servicio/);
  });

  it("acepta 'mañana' con acento o sin él y fechas con hora", async () => {
    const r = await call("check_availability", { ...ctx(), service: "corte", date_from: `${day}T00:00:00`, part_of_day: "Mañana" });
    expect(r.status).toBe(200);
  });

  it("get_business_info responde precios, horarios y ubicación", async () => {
    const precios = await call("get_business_info", { ...ctx(), topic: "precios" });
    expect(precios.body.answer).toMatch(/Corte de caballero: doscientos pesos/);
    const horarios = await call("get_business_info", { ...ctx(), topic: "horarios" });
    expect(horarios.body.answer).toMatch(/domingo: cerrado/);
    const ubicacion = await call("get_business_info", { ...ctx(), topic: "ubicación" });
    expect(ubicacion.body.answer).toMatch(/Revolución/);
    const raro = await call("get_business_info", { ...ctx(), topic: "clima" });
    expect(raro.body.answer).toMatch(/tarjeta/); // cae en "otro" → FAQ
  });

  it("take_message guarda el recado", async () => {
    const c = ctx();
    const r = await call("take_message", { ...c, caller_name: "Laura", message: "Quiere saber si atienden a domicilio.", callback_phone: "664 555 1234" });
    expect(r.body.ok).toBe(true);
    const { data } = await serviceClient().from("messages_taken").select("caller_e164, body").eq("conversation_id", c.conversation_id).single();
    expect(data).toEqual({ caller_e164: "+526645551234", body: "Quiere saber si atienden a domicilio." });
  });
});
