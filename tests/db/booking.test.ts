import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cancelBooking, checkAvailability, createBooking, findUpcoming, rescheduleBooking } from "@/lib/booking";
import { invalidateBusinessCache } from "@/lib/business-data";
import { formatLocalTime, zonedToUtc } from "@/lib/time";
import { cleanupTestAppointments, ids, serviceClient, testWednesday, TEST_TAG } from "./helpers";

const TZ = "America/Tijuana";
const db = serviceClient();
let day: string;
const at = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return zonedToUtc(day, h! * 60 + m!, TZ);
};
const phone = () => `+52664${Math.floor(1_000_000 + Math.random() * 8_999_999)}`;

beforeAll(() => {
  day = testWednesday();
  invalidateBusinessCache(ids.chuy);
});
afterAll(cleanupTestAppointments);

describe("restricción de exclusión (a nivel BD)", () => {
  it("impide dos citas traslapadas del mismo staff, incluso insertando directo", async () => {
    const base = {
      business_id: ids.chuy,
      customer_id: ids.customers.ricardo,
      staff_id: ids.staff.memo,
      service_id: ids.services.corte,
      conversation_id: `${TEST_TAG}-excl`,
    };
    const first = await db.from("appointments").insert({
      ...base, starts_at: at("10:00").toISOString(), ends_at: at("10:30").toISOString(), blocked_until: at("10:35").toISOString(),
    });
    expect(first.error).toBeNull();
    const overlap = await db.from("appointments").insert({
      ...base, starts_at: at("10:30").toISOString(), ends_at: at("11:00").toISOString(), blocked_until: at("11:05").toISOString(),
    });
    expect(overlap.error?.code).toBe("23P01"); // choca con el buffer 10:30–10:35
    const after = await db.from("appointments").insert({
      ...base, starts_at: at("10:35").toISOString(), ends_at: at("11:05").toISOString(), blocked_until: at("11:10").toISOString(),
    });
    expect(after.error).toBeNull();
  });

  it("una cita cancelada no bloquea el horario", async () => {
    const base = {
      business_id: ids.chuy, customer_id: ids.customers.ricardo, staff_id: ids.staff.memo,
      service_id: ids.services.corte, conversation_id: `${TEST_TAG}-cancel`,
      starts_at: at("15:00").toISOString(), ends_at: at("15:30").toISOString(), blocked_until: at("15:35").toISOString(),
    };
    expect((await db.from("appointments").insert({ ...base, status: "cancelled" })).error).toBeNull();
    expect((await db.from("appointments").insert(base)).error).toBeNull();
  });
});

describe("checkAvailability", () => {
  it("resuelve 'un degradado' y ofrece máximo 5 horarios", async () => {
    const r = await checkAvailability(db, ids.chuy, { service: "un degradado", dateFrom: day });
    expect(r.kind).toBe("ok");
    if (r.kind !== "ok") return;
    expect(r.service.id).toBe(ids.services.fade);
    expect(r.slots.length).toBeGreaterThan(0);
    expect(r.slots.length).toBeLessThanOrEqual(5);
  });

  it("no inventa servicios", async () => {
    expect((await checkAvailability(db, ids.chuy, { service: "uñas acrílicas", dateFrom: day })).kind).toBe("service_not_found");
  });

  it("Beto no hace tinte", async () => {
    const r = await checkAvailability(db, ids.chuy, { service: "tinte", dateFrom: day, staffName: "Beto" });
    expect(r.kind).toBe("staff_cannot_do_service");
  });

  it("staff desconocido lista al equipo", async () => {
    const r = await checkAvailability(db, ids.chuy, { service: "corte", dateFrom: day, staffName: "Panchito" });
    expect(r).toMatchObject({ kind: "staff_not_found", staffNames: ["Beto", "Chuy", "Memo"] });
  });

  it("filtra por la tarde y por staff", async () => {
    const r = await checkAvailability(db, ids.chuy, { service: "corte", dateFrom: day, staffName: "beto", partOfDay: "tarde" });
    expect(r.kind).toBe("ok");
    if (r.kind !== "ok") return;
    expect(r.slots.every((s) => s.staffName === "Beto")).toBe(true);
    expect(r.slots.every((s) => formatLocalTime(s.start, TZ) >= "12:00")).toBe(true);
  });

  it("un día festivo busca en los días siguientes", async () => {
    const r = await checkAvailability(db, ids.chuy, { service: "corte", dateFrom: "2026-12-25", dateTo: "2026-12-28", now: new Date("2026-12-20T18:00:00Z") });
    expect(r.kind).toBe("ok");
    if (r.kind !== "ok") return;
    expect(r.slots.length).toBeGreaterThan(0);
    expect(r.slots.every((s) => s.start >= new Date("2026-12-26T08:00:00Z"))).toBe(true);
  });
});

describe("createBooking / reprogramar / cancelar", () => {
  it("crea la cita y crea al cliente", async () => {
    const p = phone();
    const r = await createBooking(db, ids.chuy, {
      serviceId: ids.services.corte, staffId: ids.staff.chuy, start: at("12:00"),
      customerName: "Prueba Uno", customerPhone: p, conversationId: `${TEST_TAG}-1`,
    });
    expect(r.ok).toBe(true);
    const { data } = await db.from("customers").select("name").eq("business_id", ids.chuy).eq("phone_e164", p).single();
    expect(data?.name).toBe("Prueba Uno");
  });

  it("horario ocupado → slot_taken con alternativas", async () => {
    await createBooking(db, ids.chuy, {
      serviceId: ids.services.corte, staffId: ids.staff.beto, start: at("13:00"),
      customerName: "A", customerPhone: phone(), conversationId: `${TEST_TAG}-2`,
    });
    const r = await createBooking(db, ids.chuy, {
      serviceId: ids.services.corte, staffId: ids.staff.beto, start: at("13:00"),
      customerName: "B", customerPhone: phone(), conversationId: `${TEST_TAG}-3`,
    });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.reason).toBe("slot_taken");
    expect(r.alternatives.length).toBeGreaterThan(0);
    expect(r.alternatives.length).toBeLessThanOrEqual(3);
  });

  it("5 llamadas simultáneas por el mismo horario: solo una gana", async () => {
    const results = await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        createBooking(db, ids.chuy, {
          serviceId: ids.services.fade, staffId: ids.staff.chuy, start: at("17:00"),
          customerName: `Concurrente ${i}`, customerPhone: phone(), conversationId: `${TEST_TAG}-c${i}`,
        }),
      ),
    );
    // Muestra el motivo de cada intento si llega a fallar (diagnóstico de intermitencias).
    expect(results.map((r) => (r.ok ? "ok" : r.reason)).sort()).toEqual(["ok", "slot_taken", "slot_taken", "slot_taken", "slot_taken"]);
  });

  it("fuera de horario → outside_hours", async () => {
    const r = await createBooking(db, ids.chuy, {
      serviceId: ids.services.corte, staffId: ids.staff.chuy, start: at("21:00"),
      customerName: "X", customerPhone: phone(), conversationId: `${TEST_TAG}-4`,
    });
    expect(r).toMatchObject({ ok: false, reason: "outside_hours" });
  });

  it("staff de otro negocio → invalid_staff", async () => {
    const r = await createBooking(db, ids.chuy, {
      serviceId: ids.services.corte, staffId: ids.staff.luz, start: at("12:00"),
      customerName: "X", customerPhone: phone(), conversationId: `${TEST_TAG}-5`,
    });
    expect(r).toMatchObject({ ok: false, reason: "invalid_staff" });
  });

  it("encuentra, reprograma y cancela", async () => {
    const p = phone();
    const created = await createBooking(db, ids.chuy, {
      serviceId: ids.services.corte, staffId: ids.staff.memo, start: at("12:30"),
      customerName: "Cliente Ciclo", customerPhone: p, conversationId: `${TEST_TAG}-6`,
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const upcoming = await findUpcoming(db, ids.chuy, p);
    expect(upcoming.map((u) => u.id)).toEqual([created.appointmentId]);
    expect(upcoming[0]).toMatchObject({ serviceName: "Corte de caballero", staffName: "Memo" });

    const moved = await rescheduleBooking(db, ids.chuy, { appointmentId: created.appointmentId, newStart: at("12:45") });
    expect(moved.ok).toBe(true); // se traslapa con su propio horario anterior: debe ignorarse

    const cancelled = await cancelBooking(db, ids.chuy, { appointmentId: created.appointmentId, reason: "No puede asistir" });
    expect(cancelled.ok).toBe(true);
    expect(await findUpcoming(db, ids.chuy, p)).toEqual([]);
    expect((await cancelBooking(db, ids.chuy, { appointmentId: created.appointmentId })).ok).toBe(false);
  });

  it("no puede cancelar citas de otro negocio", async () => {
    const r = await cancelBooking(db, ids.luz, { appointmentId: "50000000-0000-4000-a000-000000000001" });
    expect(r).toEqual({ ok: false, reason: "not_found" });
  });
});
