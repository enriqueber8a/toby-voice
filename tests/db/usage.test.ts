import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as tools } from "@/app/api/agent/tools/[tool]/route";
import { POST as init } from "@/app/api/webhooks/elevenlabs/init/route";
import { invalidateBusinessCache } from "@/lib/business-data";
import { monthUsage } from "@/lib/usage";
import { ids, serviceClient } from "./helpers";

const db = serviceClient();
const conv = `test-usage-${Date.now()}`;

beforeAll(async () => {
  await db.from("businesses").update({ monthly_minutes_limit: 1 }).eq("id", ids.luz);
  await db.from("calls").insert({ business_id: ids.luz, conversation_id: conv, started_at: new Date().toISOString(), duration_s: 120, outcome: "info" });
  invalidateBusinessCache(ids.luz);
});
afterAll(async () => {
  await db.from("calls").delete().eq("conversation_id", conv);
  await db.from("businesses").update({ monthly_minutes_limit: 300 }).eq("id", ids.luz);
});

describe("límite de minutos por plan", () => {
  it("calcula el uso del mes", async () => {
    const { data: b } = await db.from("businesses").select("id, timezone, monthly_minutes_limit").eq("id", ids.luz).single();
    const u = await monthUsage(db, b!);
    expect(u.minutes).toBeGreaterThanOrEqual(2);
    expect(u.ratio).toBeGreaterThanOrEqual(1);
  });

  it("al pasar el límite, el agente entra en modo solo recados", async () => {
    const req = new NextRequest("http://localhost/api/webhooks/elevenlabs/init", {
      method: "POST",
      headers: { authorization: `Bearer ${process.env.AGENT_TOOL_SECRET}`, "content-type": "application/json" },
      body: JSON.stringify({ caller_id: "+525511112222", called_number: "+525500000002" }),
    });
    const body = await (await init(req)).json();
    expect(body.dynamic_variables.service_mode).toBe("solo_recados");
  });

  it("y las tools de agenda se niegan con un say amable; los recados siguen", async () => {
    const call = (tool: string, extra: Record<string, unknown>) =>
      tools(
        new NextRequest(`http://localhost/api/agent/tools/${tool}`, {
          method: "POST",
          headers: { authorization: `Bearer ${process.env.AGENT_TOOL_SECRET}`, "content-type": "application/json", "x-forwarded-for": "10.0.0.9" },
          body: JSON.stringify({ business_id: ids.luz, ...extra }),
        }),
        { params: Promise.resolve({ tool }) },
      ).then((r) => r.json());
    const avail = await call("check_availability", { service: "corte", date_from: "2027-01-05" });
    expect(avail.error).toBe("limite_de_minutos");
    const info = await call("get_business_info", { topic: "precios" });
    expect(info.answer).toBeTruthy();
  });
});
