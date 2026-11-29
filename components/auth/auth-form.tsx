"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AuthState } from "@/app/(auth)/actions";

type Props = {
  mode: "login" | "registro";
  action: (state: AuthState, form: FormData) => Promise<AuthState>;
  next?: string;
  notice?: string;
};

export function AuthForm({ mode, action, next, notice }: Props) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const isLogin = mode === "login";
  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      {next && <input type="hidden" name="next" value={next} />}
      {!isLogin && (
        <div className="grid gap-2">
          <Label htmlFor="name">Tu nombre</Label>
          <Input id="name" name="name" autoComplete="name" required defaultValue={state?.fields?.name} className="h-12 text-base" />
        </div>
      )}
      <div className="grid gap-2">
        <Label htmlFor="email">Correo</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required defaultValue={state?.fields?.email} className="h-12 text-base" />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="password">Contraseña</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete={isLogin ? "current-password" : "new-password"}
          required
          minLength={isLogin ? undefined : 10}
          className="h-12 text-base"
          aria-describedby={isLogin ? undefined : "password-hint"}
        />
        {!isLogin && (
          <p id="password-hint" className="text-sm text-ink-3">
            Mínimo 10 caracteres, con letras y números.
          </p>
        )}
      </div>
      {(state?.error || notice) && (
        <p role="alert" className="rounded-2xl px-4 py-3 text-sm" style={{ color: "var(--chip-message-fg)", background: "var(--chip-message-bg)" }}>
          {state?.error ?? notice}
        </p>
      )}
      <Button type="submit" disabled={pending} className="h-12 rounded-full text-base font-bold">
        {pending ? "Un momento…" : isLogin ? "Entrar" : "Crear cuenta"}
      </Button>
      <p className="text-center text-sm text-ink-2">
        {isLogin ? (
          <>
            ¿Aún no tienes cuenta?{" "}
            <Link href="/registro" className="font-bold text-aqua-ink underline-offset-4 hover:underline">
              Regístrate gratis
            </Link>
          </>
        ) : (
          <>
            ¿Ya tienes cuenta?{" "}
            <Link href="/login" className="font-bold text-aqua-ink underline-offset-4 hover:underline">
              Inicia sesión
            </Link>
          </>
        )}
      </p>
    </form>
  );
}
