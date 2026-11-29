import { NextResponse } from "next/server";
import { requireBusiness } from "@/lib/auth";
import { authUrl } from "@/lib/google-calendar";

/** Inicia el OAuth de Google Calendar para el negocio activo (solo dueño). */
export async function GET() {
  const { business } = await requireBusiness({ owner: true });
  try {
    return NextResponse.redirect(authUrl(business.id));
  } catch {
    return NextResponse.redirect(new URL("/negocio?google=no-configurado", process.env.APP_BASE_URL ?? "http://localhost:3000"));
  }
}
