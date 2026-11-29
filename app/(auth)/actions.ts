"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getServerEnv } from "@/lib/env.server";
import { createClient } from "@/lib/supabase/server";

export type AuthState = { error?: string; fields?: Record<string, string> } | undefined;

const loginSchema = z.object({
  email: z.email({ error: "Escribe un correo válido." }),
  password: z.string().min(1, "Escribe tu contraseña."),
  next: z.string().optional(),
});

const signupSchema = z.object({
  name: z.string().trim().min(2, "Escribe tu nombre.").max(80),
  email: z.email({ error: "Escribe un correo válido." }),
  password: z
    .string()
    .min(10, "La contraseña necesita al menos 10 caracteres.")
    .regex(/[a-zA-Z]/, "Incluye al menos una letra.")
    .regex(/\d/, "Incluye al menos un número."),
});

function safeNext(next: string | undefined): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
}

export async function signIn(_: AuthState, form: FormData): Promise<AuthState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, fields: { email: String(form.get("email") ?? "") } };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: parsed.data.email, password: parsed.data.password });
  if (error) {
    return { error: "Correo o contraseña incorrectos. Revisa los datos o recupera tu contraseña.", fields: { email: parsed.data.email } };
  }
  redirect(safeNext(parsed.data.next));
}

export async function signUp(_: AuthState, form: FormData): Promise<AuthState> {
  const parsed = signupSchema.safeParse(Object.fromEntries(form));
  const fields = { name: String(form.get("name") ?? ""), email: String(form.get("email") ?? "") };
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, fields };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.name },
      emailRedirectTo: `${getServerEnv().APP_BASE_URL}/auth/confirm?next=/onboarding`,
    },
  });
  if (error) {
    const msg = /registered|exists/i.test(error.message)
      ? "Ya existe una cuenta con ese correo. Inicia sesión."
      : "No pudimos crear tu cuenta. Intenta de nuevo en un momento.";
    return { error: msg, fields };
  }
  if (!data.session) return { error: "Te mandamos un correo para confirmar tu cuenta. Ábrelo para continuar.", fields };
  redirect("/onboarding");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
