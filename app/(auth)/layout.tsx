import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { VoiceWave } from "@/components/brand/voice-wave";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-bottle p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <Link href="/" aria-label="Inicio de Toby">
          <Logo inverted />
        </Link>
        <div className="max-w-md">
          <VoiceWave bars={11} className="mb-8 h-10" />
          <p className="sign-wide text-5xl leading-[0.95]">Contesta Toby. Tú sigues cortando.</p>
          <p className="mt-6 text-lg text-white/75">
            Toby atiende tus llamadas, agenda con tu disponibilidad real y te deja todo anotado.
          </p>
        </div>
        <p className="text-sm text-white/50">Hecho para barberías, peluquerías y negocios con recepción.</p>
      </aside>
      <main className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <Link href="/" className="mb-10 inline-block lg:hidden" aria-label="Inicio de Toby">
            <Logo />
          </Link>
          {children}
        </div>
      </main>
    </div>
  );
}
