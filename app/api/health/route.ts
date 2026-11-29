import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

/** Monitoreo (uptime): verifica que la app y la base respondan. */
export async function GET() {
  const started = Date.now();
  const { error } = await createAdminClient().from("businesses").select("id", { head: true, count: "exact" }).limit(1);
  return NextResponse.json(
    { ok: !error, db: error ? "error" : "ok", ms: Date.now() - started },
    { status: error ? 503 : 200, headers: { "cache-control": "no-store" } },
  );
}
