"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { BUSINESS_COOKIE, getMemberships } from "@/lib/auth";

export async function switchBusiness(form: FormData) {
  const id = String(form.get("business_id") ?? "");
  const memberships = await getMemberships();
  if (!memberships.some((m) => m.business.id === id)) return;
  (await cookies()).set(BUSINESS_COOKIE, id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 365 });
  redirect("/dashboard");
}
