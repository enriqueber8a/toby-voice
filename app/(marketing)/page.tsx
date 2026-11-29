import Link from "next/link";
import { CalendarCheck, MessageCircle, PhoneForwarded, Sparkles } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { VoiceWave } from "@/components/brand/voice-wave";

const FEATURES = [
  { icon: CalendarCheck, title: "Agenda con tu disponibilidad real", body: "Revisa horarios, equipo y servicios antes de ofrecer una hora. Nunca empalma citas." },
  { icon: MessageCircle, title: "Confirma por WhatsApp", body: "Tu cliente recibe la confirmación al colgar y un recordatorio un día antes." },
  { icon: PhoneForwarded, title: "Te pasa la llamada si hace falta", body: "Si piden hablar contigo o hay una queja, transfiere a tu celular o te deja el recado." },
  { icon: Sparkles, title: "Reconoce a tus clientes", body: "Saluda por su nombre a quien ya vino y recuerda su último servicio." },
];

export default function Inicio() {
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
        <Logo />
        <nav className="flex items-center gap-2">
          <Link href="/login" className="rounded-full px-4 py-2 text-sm font-bold text-ink-2 hover:text-ink">Entrar</Link>
          <Link href="/registro" className="rounded-full bg-bottle px-5 py-2.5 text-sm font-bold text-white">Probar gratis</Link>
        </nav>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 pt-10 pb-20 sm:px-8 lg:grid-cols-[1.2fr_1fr] lg:pt-16">
          <div>
            <p className="mb-5 inline-flex items-center gap-2 rounded-full bg-aqua/30 px-3 py-1 text-sm font-bold text-bottle">
              <VoiceWave bars={4} className="h-3.5" /> Recepcionista con IA, en español
            </p>
            <h1 className="sign-wide text-[clamp(2.75rem,7vw,5.5rem)] text-bottle">Tu recepcionista que nunca cuelga.</h1>
            <p className="mt-6 max-w-xl text-lg text-ink-2">
              Toby contesta las llamadas de tu barbería o estética las 24 horas, agenda citas, responde precios y horarios, y te deja
              todo anotado en tu panel.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/registro" className="inline-flex h-13 items-center rounded-full bg-signal-ink px-7 text-base font-bold text-white">Configúralo en 10 minutos</Link>
              <Link href="#como" className="inline-flex h-13 items-center rounded-full border border-line bg-surface px-7 text-base font-bold">Cómo funciona</Link>
            </div>
          </div>

          <figure className="rounded-[28px] bg-bottle p-6 text-white shadow-[0_30px_60px_-30px_rgba(14,59,51,0.6)]" aria-label="Ejemplo de llamada">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-white/70">Llamada entrante · 4:12 p. m.</span>
              <VoiceWave bars={9} />
            </div>
            <ol className="mt-5 space-y-3 text-[15px]">
              <li className="max-w-[85%] rounded-[20px] rounded-tl-md bg-white/10 px-4 py-2.5">¡Hola, Ricardo! Gracias por llamar a Barbería Don Chuy, te atiende Toby.</li>
              <li className="ml-auto max-w-[85%] rounded-[20px] rounded-tr-md bg-aqua px-4 py-2.5 text-bottle">Quiero un fade mañana en la tarde.</li>
              <li className="max-w-[85%] rounded-[20px] rounded-tl-md bg-white/10 px-4 py-2.5">Tengo a las cuatro y media con Chuy o a las cinco con Beto. Son doscientos cincuenta pesos.</li>
            </ol>
            <figcaption className="mt-5 flex items-center gap-2 rounded-2xl px-3 py-2 text-sm font-bold" style={{ background: "var(--chip-booked-bg)", color: "var(--chip-booked-fg)" }}>
              <CalendarCheck className="size-4" /> Agendó · mañana 4:30 p. m. con Chuy
            </figcaption>
          </figure>
        </section>

        <section id="como" className="bg-surface py-20">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <h2 className="sign max-w-2xl text-4xl text-bottle sm:text-5xl">Lo que hace una buena recepcionista, sin descanso.</h2>
            <ul className="mt-12 grid gap-4 sm:grid-cols-2">
              {FEATURES.map(({ icon: Icon, title, body }) => (
                <li key={title} className="rounded-[20px] border border-line p-6">
                  <Icon className="size-6 text-aqua-ink" aria-hidden />
                  <p className="mt-4 text-lg font-extrabold">{title}</p>
                  <p className="mt-1 text-ink-2">{body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
          <div className="rounded-[28px] bg-bottle px-6 py-12 text-center text-white sm:px-12">
            <p className="sign-wide text-4xl sm:text-5xl">Deja de perder clientes por no contestar.</p>
            <p className="mx-auto mt-4 max-w-xl text-white/75">Desvía tu número a Toby solo cuando no contestas, o déjale todas las llamadas.</p>
            <Link href="/registro" className="mt-8 inline-flex h-13 items-center rounded-full bg-signal-ink px-8 text-base font-bold text-white">Empezar gratis</Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-8 text-sm text-ink-3 sm:px-8">
          <p>© {new Date().getFullYear()} Toby</p>
          <p>
            Las llamadas pueden ser grabadas para mejorar el servicio.{" "}
            <Link href="/privacidad" className="font-bold text-aqua-ink underline-offset-4 hover:underline">Aviso de privacidad</Link>
          </p>
        </div>
      </footer>
    </div>
  );
}
