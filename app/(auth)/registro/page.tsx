import type { Metadata } from "next";
import { AuthForm } from "@/components/auth/auth-form";
import { signUp } from "../actions";

export const metadata: Metadata = { title: "Crear cuenta" };

export default function RegistroPage() {
  return (
    <>
      <h1 className="sign mb-2 text-4xl text-bottle">Empieza con Toby</h1>
      <p className="mb-8 text-ink-2">En 10 minutos tu negocio tendrá recepcionista. Sin tarjeta.</p>
      <AuthForm mode="registro" action={signUp} />
    </>
  );
}
