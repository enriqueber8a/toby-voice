import { NextResponse, type NextRequest } from "next/server";
import { getActiveMembership } from "@/lib/auth";
import { connectWithCode, verifyState } from "@/lib/google-calendar";
import { createAdminClient } from "@/lib/supabase/admin";

/** Callback de OAuth: valida el state firmado y que el usuario sea dueño de ese negocio. */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const back = (q: string) => NextResponse.redirect(new URL(`/negocio?google=${q}`, url.origin));
  const code = url.searchParams.get("code");
  const businessId = verifyState(url.searchParams.get("state") ?? "");
  if (!code || !businessId) return back("error");
  const m = await getActiveMembership();
  if (!m || m.business.id !== businessId || m.role !== "owner") return back("error");
  try {
    await connectWithCode(createAdminClient(), businessId, code);
    return back("conectado");
  } catch (err) {
    console.error("[google/callback]", err);
    return back("error");
  }
}
