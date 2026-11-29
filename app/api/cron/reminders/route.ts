import { NextResponse, type NextRequest } from "next/server";
import { getServerEnv } from "@/lib/env.server";
import { createTwilioSender } from "@/lib/messaging";
import { runReminders } from "@/lib/reminders";
import { verifyBearer } from "@/lib/security";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Vercel Cron (vercel.json) llama con `Authorization: Bearer <CRON_SECRET>`.
 * https://vercel.com/docs/cron-jobs/manage-cron-jobs#securing-cron-jobs
 */
export async function GET(request: NextRequest) {
  if (!verifyBearer(request.headers.get("authorization"), getServerEnv().CRON_SECRET)) {
    return NextResponse.json({ error: "no_autorizado" }, { status: 401 });
  }
  const result = await runReminders(createAdminClient(), createTwilioSender());
  return NextResponse.json({ ok: true, ...result });
}
