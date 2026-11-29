"use client";

import { useActionState, useRef, useState } from "react";
import Script from "next/script";
import { Play, Square } from "lucide-react";
import { addFaq, saveAgent, type AgentState } from "@/app/(panel)/agente/actions";
import { field } from "@/components/panel/business-forms";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function Feedback({ state }: { state: AgentState }) {
  if (state?.error) return <p role="alert" className="text-sm font-semibold" style={{ color: "var(--chip-transfer-fg)" }}>{state.error}</p>;
  if (state?.ok) return <p role="status" className="text-sm font-semibold" style={{ color: "var(--chip-booked-fg)" }}>{state.ok}</p>;
  return null;
}

export type VoiceOption = { id: string; name: string; previewUrl: string | null; description: string };

export type AgentValues = {
  greeting: string;
  tone: string;
  policies: string;
  transferPhone: string;
  voiceId: string;
  address: string;
  recordingNotice: boolean;
  audioRetentionDays: number;
  defaultGreeting: string;
};

function VoicePicker({ voices, value }: { voices: VoiceOption[]; value: string }) {
  const [selected, setSelected] = useState(value);
  const [playing, setPlaying] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const toggle = (v: VoiceOption) => {
    if (!v.previewUrl) return;
    audio.current?.pause();
    if (playing === v.id) return setPlaying(null);
    audio.current = new Audio(v.previewUrl);
    audio.current.onended = () => setPlaying(null);
    void audio.current.play();
    setPlaying(v.id);
  };
  if (voices.length === 0) {
    return (
      <label className="grid gap-1 text-sm font-semibold">
        ID de voz <span className="font-normal text-ink-3">(conecta tu API key de ElevenLabs para elegir y escuchar voces aquí; vacío = voz por defecto)</span>
        <input name="voice_id" defaultValue={value} className={field} placeholder="Voice ID de la Voice Library" />
      </label>
    );
  }
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">Voz</legend>
      <input type="hidden" name="voice_id" value={selected} />
      <div className="grid gap-2 sm:grid-cols-2">
        {voices.map((v) => (
          <div key={v.id} className={cn("flex items-center gap-3 rounded-2xl border p-3", selected === v.id ? "border-aqua-ink bg-aqua/15" : "border-line")}>
            <button type="button" onClick={() => toggle(v)} disabled={!v.previewUrl} aria-label={`Escuchar ${v.name}`} className="grid size-10 shrink-0 place-items-center rounded-full bg-signal-ink text-white disabled:opacity-40">
              {playing === v.id ? <Square className="size-4" /> : <Play className="size-4" />}
            </button>
            <label className="flex flex-1 cursor-pointer items-center justify-between gap-2">
              <span>
                <span className="block font-bold">{v.name}</span>
                <span className="block text-xs text-ink-3">{v.description}</span>
              </span>
              <input type="radio" name="voice_choice" checked={selected === v.id} onChange={() => setSelected(v.id)} className="size-4 accent-[var(--bottle)]" />
            </label>
          </div>
        ))}
      </div>
    </fieldset>
  );
}

export function AgentForm({ values, voices }: { values: AgentValues; voices: VoiceOption[] }) {
  const [state, action, pending] = useActionState(saveAgent, undefined);
  return (
    <form action={action} className="grid gap-5">
      <VoicePicker voices={voices} value={values.voiceId} />
      <label className="grid gap-1 text-sm font-semibold">
        Saludo
        <textarea name="greeting" rows={2} maxLength={300} defaultValue={values.greeting} placeholder={values.defaultGreeting} className="rounded-[20px] border border-line bg-surface px-4 py-3 text-sm" />
        <span className="font-normal text-ink-3">A los clientes que ya conoce, Toby los saluda por su nombre.</span>
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-semibold">Tono
          <select name="tone" defaultValue={values.tone} className={field}>
            <option value="cálido">Cálido</option>
            <option value="formal">Formal</option>
            <option value="casual">Casual</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm font-semibold">Transferir llamadas a
          <input name="transfer_phone" inputMode="tel" defaultValue={values.transferPhone} placeholder="664 123 4567" className={field} />
        </label>
      </div>
      <label className="grid gap-1 text-sm font-semibold">Dirección
        <input name="address" defaultValue={values.address} className={field} placeholder="Av. Revolución 1234, Zona Centro" />
      </label>
      <label className="grid gap-1 text-sm font-semibold">
        Reglas y políticas
        <textarea name="policies" rows={3} maxLength={2000} defaultValue={values.policies} placeholder="Cancelaciones con 2 horas de anticipación. Tolerancia de 15 minutos. Sin anticipo." className="rounded-[20px] border border-line bg-surface px-4 py-3 text-sm" />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" name="recording_notice" defaultChecked={values.recordingNotice} className="size-4 accent-[var(--bottle)]" />
          Avisar que la llamada puede ser grabada
        </label>
        <label className="grid gap-1 text-sm font-semibold">Guardar audio (días)
          <input type="number" name="audio_retention_days" min={0} max={365} defaultValue={values.audioRetentionDays} className={field} />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending} className="h-11 rounded-full px-6 font-bold">{pending ? "Guardando…" : "Guardar"}</Button>
        <Feedback state={state} />
      </div>
    </form>
  );
}

export function FaqForm() {
  const [state, action, pending] = useActionState(addFaq, undefined);
  return (
    <form action={action} className="grid gap-3">
      <input name="question" required placeholder="¿Aceptan tarjeta?" className={field} aria-label="Pregunta" />
      <textarea name="answer" required rows={2} placeholder="Sí, débito y crédito." className="rounded-[20px] border border-line bg-surface px-4 py-3 text-sm" aria-label="Respuesta" />
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending} className="h-11 rounded-full px-6 font-bold">Agregar</Button>
        <Feedback state={state} />
      </div>
    </form>
  );
}

/**
 * Widget web de ElevenLabs para hablar con el agente desde el navegador.
 * https://elevenlabs.io/docs/eleven-agents/customization/widget
 * El webhook de inicio no corre aquí: se pasan las variables dinámicas a mano.
 */
export function TryToby({ agentId, variables }: { agentId: string; variables: Record<string, string> }) {
  return (
    <div className="rounded-[28px] bg-bottle p-6 text-white">
      <Script src="https://unpkg.com/@elevenlabs/convai-widget-embed" strategy="afterInteractive" />
      <p className="sign text-2xl">Habla con Toby</p>
      <p className="mt-1 text-sm text-white/70">Usa el micrófono de tu compu o celular. Las citas que agendes aquí son reales.</p>
      <div className="mt-4 min-h-24">
        {/* @ts-expect-error: elemento personalizado del widget de ElevenLabs */}
        <elevenlabs-convai agent-id={agentId} dynamic-variables={JSON.stringify(variables)} variant="expanded" />
      </div>
    </div>
  );
}
