import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";

export const metadata: Metadata = { title: "Aviso de privacidad" };

/**
 * Aviso de privacidad simplificado (LFPDPPP). Plantilla: debe revisarlo un
 * abogado y completarse con los datos del responsable antes de producción.
 */
export default function Privacidad() {
  return (
    <div className="mx-auto max-w-3xl px-5 py-10 sm:px-8">
      <Link href="/" aria-label="Inicio"><Logo /></Link>
      <h1 className="sign mt-10 text-4xl text-bottle">Aviso de privacidad</h1>
      <div className="mt-6 space-y-5 text-[15px] leading-relaxed text-ink-2">
        <p><b className="text-ink">Responsable.</b> Toby (en adelante, “Toby”) y cada negocio que usa Toby para atender sus llamadas son responsables del tratamiento de los datos personales que se recaban en esas llamadas.</p>
        <p><b className="text-ink">Datos que tratamos.</b> Número de teléfono, nombre, servicio solicitado, fecha y hora de la cita, el contenido de la conversación (transcripción y, si el negocio lo activa, grabación de audio) y los recados que dejes.</p>
        <p><b className="text-ink">Para qué.</b> Agendar, mover o cancelar tu cita; enviarte la confirmación y recordatorios por WhatsApp o SMS; responder tus dudas; pasar tu llamada o recado al negocio; y mejorar la calidad del servicio.</p>
        <p><b className="text-ink">Grabación.</b> Al inicio de la llamada se avisa que puede ser grabada. El audio se conserva por el tiempo que configure el negocio (30 días por defecto) y después se elimina.</p>
        <p><b className="text-ink">Con quién se comparten.</b> Con el negocio al que llamaste y con los proveedores que hacen posible el servicio (voz e inteligencia artificial, telefonía y mensajería, alojamiento), solo para las finalidades anteriores.</p>
        <p><b className="text-ink">Tus derechos (ARCO).</b> Puedes pedir acceso, rectificación, cancelación u oposición al tratamiento de tus datos, o revocar tu consentimiento, escribiendo al negocio o a Toby. Para dejar de recibir mensajes responde “BAJA”.</p>
        <p><b className="text-ink">Pagos.</b> Toby no pide ni guarda datos de tarjetas.</p>
        <p className="text-sm text-ink-3">Última actualización: noviembre de 2026.</p>
      </div>
    </div>
  );
}
