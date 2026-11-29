import { beforeAll, describe, expect, it } from "vitest";
import { anonClient, ids, signIn, type Client } from "./helpers";

// Sección 9: un dueño jamás ve datos de otro negocio.
describe("aislamiento entre negocios (RLS)", () => {
  let chuy: Client;
  let luz: Client;
  beforeAll(async () => {
    chuy = await signIn("dueno@donchuy.test");
    luz = await signIn("dueno@esteticaluz.test");
  });

  it("cada dueño solo ve su negocio", async () => {
    expect((await chuy.from("businesses").select("id")).data?.map((b) => b.id)).toEqual([ids.chuy]);
    expect((await luz.from("businesses").select("id")).data?.map((b) => b.id)).toEqual([ids.luz]);
  });

  it.each([
    "calls", "customers", "appointments", "services", "staff", "faq", "messages_taken",
    "business_hours", "business_closures", "staff_hours", "staff_services", "notifications",
  ] as const)("Luz no lee %s de Don Chuy", async (table) => {
    const { data, error } = await luz.from(table).select("business_id").eq("business_id", ids.chuy);
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it("Don Chuy sí ve sus llamadas y clientes", async () => {
    expect((await chuy.from("calls").select("id")).data?.length).toBeGreaterThanOrEqual(3);
    expect((await chuy.from("customers").select("id")).data?.length).toBeGreaterThanOrEqual(3);
  });

  it("Luz no puede editar ni crear nada en Don Chuy", async () => {
    const upd = await luz.from("services").update({ price_mxn: 1 }).eq("business_id", ids.chuy).select("id");
    expect(upd.data).toEqual([]);
    const ins = await luz.from("services").insert({ business_id: ids.chuy, name: "Intruso", duration_min: 30 });
    expect(ins.error?.code).toBe("42501");
    const biz = await luz.from("businesses").update({ name: "Hackeado" }).eq("id", ids.chuy).select("id");
    expect(biz.data).toEqual([]);
  });

  it("Luz no puede agregarse al equipo de Don Chuy", async () => {
    const { data: me } = await luz.auth.getUser();
    const { error } = await luz.from("users_businesses").insert({ user_id: me.user!.id, business_id: ids.chuy, role: "staff" });
    expect(error?.code).toBe("42501");
  });

  it("una cita no puede apuntar al staff de otro negocio (FK compuesta)", async () => {
    const { error } = await luz.from("appointments").insert({
      business_id: ids.luz,
      customer_id: "40000000-0000-4000-a000-000000000011",
      staff_id: ids.staff.chuy,
      service_id: ids.services.luzCorte,
      starts_at: "2027-01-05T18:00:00Z",
      ends_at: "2027-01-05T19:00:00Z",
      blocked_until: "2027-01-05T19:10:00Z",
    });
    expect(error?.code).toBe("23503");
  });
});

describe("permisos dentro del negocio", () => {
  it("el dueño no puede asignarse número Twilio ni agente (columnas del servidor)", async () => {
    const chuy = await signIn("dueno@donchuy.test");
    const { error } = await chuy.from("businesses").update({ phone_e164: "+526640009999" }).eq("id", ids.chuy);
    expect(error?.code).toBe("42501");
  });

  it("el dueño sí edita la configuración", async () => {
    const chuy = await signIn("dueno@donchuy.test");
    const { data, error } = await chuy.from("businesses").update({ tone: "casual" }).eq("id", ids.chuy).select("tone").single();
    expect(error).toBeNull();
    expect(data?.tone).toBe("casual");
    await chuy.from("businesses").update({ tone: "cálido" }).eq("id", ids.chuy);
  });

  it("el staff lee pero no edita servicios", async () => {
    const staff = await signIn("staff@donchuy.test");
    expect((await staff.from("services").select("id")).data?.length).toBe(6);
    const upd = await staff.from("services").update({ price_mxn: 1 }).eq("id", ids.services.corte).select("id");
    expect(upd.data).toEqual([]);
  });

  it("el staff marca recados como atendidos", async () => {
    const staff = await signIn("staff@donchuy.test");
    const { data: msg } = await staff.from("messages_taken").select("id").limit(1).single();
    const { error } = await staff.from("messages_taken").update({ handled: true }).eq("id", msg!.id);
    expect(error).toBeNull();
    await staff.from("messages_taken").update({ handled: false }).eq("id", msg!.id);
  });

  it("nadie escribe llamadas desde el panel", async () => {
    const chuy = await signIn("dueno@donchuy.test");
    const { error } = await chuy.from("calls").insert({ business_id: ids.chuy, conversation_id: "x" });
    expect(error?.code).toBe("42501");
  });
});

describe("sin sesión", () => {
  it.each(["businesses", "calls", "customers", "appointments", "services"] as const)("anon no lee %s", async (t) => {
    const { error } = await anonClient().from(t).select("*").limit(1);
    expect(error?.code).toBe("42501");
  });

  it("anon no puede crear negocios", async () => {
    const { error } = await anonClient().rpc("create_business", { p_name: "X" });
    expect(error?.code).toBe("42501");
  });
});
