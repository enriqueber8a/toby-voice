import type { Metadata } from "next";
import { AuthForm } from "@/components/auth/auth-form";
import { signIn } from "../actions";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : undefined;
  const notice = sp.error === "enlace" ? "El enlace venció o ya se usó. Inicia sesión o pide uno nuevo." : undefined;
  return (
    <>
      <h1 className="sign mb-2 text-4xl text-bottle">Hola de nuevo</h1>
      <p className="mb-8 text-ink-2">Entra para ver tus llamadas y tu agenda.</p>
      <AuthForm mode="login" action={signIn} next={next} notice={notice} />
    </>
  );
}
