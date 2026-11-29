import type { Metadata } from "next";
import { Trash2 } from "lucide-react";
import { AgentForm, FaqForm, TryToby } from "@/components/panel/agent-forms";
import { Notice, PageHeader, Panel } from "@/components/panel/ui";
import { requireBusiness } from "@/lib/auth";
import { loadBusinessContext } from "@/lib/business-data";
import { buildDynamicVariables, defaultGreeting } from "@/lib/elevenlabs/dynamic-variables";
import { listSpanishVoices } from "@/lib/elevenlabs/voices";
import { fmtPhone } from "@/lib/format";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { deleteFaq } from "./actions";

export const metadata: Metadata = { title: "Agente" };

export default async function AgentePage() {
  const { business: b, role } = await requireBusiness();
  const supabase = await createClient();
  const [{ data: faq }, voices, ctx] = await Promise.all([
    supabase.from("faq").select("id, question, answer").eq("business_id", b.id).order("created_at"),
    listSpanishVoices(),
    loadBusinessContext(createAdminClient(), b.id, { fresh: true }),
  ]);
  const realAgent = b.elevenlabs_agent_id && !b.elevenlabs_agent_id.startsWith("agent_demo") ? b.elevenlabs_agent_id : null;
  const variables = Object.fromEntries(
    Object.entries(buildDynamicVariables(ctx, { now: new Date(), callerPhone: "" })).map(([k, v]) => [k, String(v)]),
  );
  const isOwner = role === "owner";

  return (
    <>
      <PageHeader title="Agente" description={<>Cómo suena y qué sabe Toby. {b.phone_e164 ? <>Número: <b>{fmtPhone(b.phone_e164)}</b>.</> : "Aún sin número asignado."}</>} />
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="grid gap-6">
          <Panel title="Voz, saludo y reglas">
            {isOwner ? (
              <AgentForm
                voices={voices}
                values={{
                  greeting: b.greeting ?? "",
                  tone: b.tone,
                  policies: b.policies ?? "",
                  transferPhone: b.transfer_phone_e164 ?? "",
                  voiceId: b.voice_id ?? "",
                  address: b.address ?? "",
                  recordingNotice: b.recording_notice,
                  audioRetentionDays: b.audio_retention_days,
                  defaultGreeting: defaultGreeting(b.name),
                }}
              />
            ) : (
              <Notice>Solo el dueño puede cambiar la configuración del agente.</Notice>
            )}
          </Panel>
          <Panel title="Preguntas frecuentes">
            <ul className="mb-5 divide-y divide-line">
              {(faq ?? []).map((f) => (
                <li key={f.id} className="flex items-start gap-3 py-3">
                  <div className="flex-1">
                    <p className="font-bold">{f.question}</p>
                    <p className="text-sm text-ink-2">{f.answer}</p>
                  </div>
                  {isOwner && (
                    <form action={deleteFaq}>
                      <input type="hidden" name="id" value={f.id} />
                      <button aria-label={`Quitar: ${f.question}`} className="grid size-9 place-items-center rounded-full hover:bg-muted"><Trash2 className="size-4" /></button>
                    </form>
                  )}
                </li>
              ))}
              {(faq ?? []).length === 0 && <li className="py-3 text-sm text-ink-3">Agrega las dudas que más te hacen por teléfono.</li>}
            </ul>
            {isOwner && <FaqForm />}
          </Panel>
        </div>

        <div id="probar" className="scroll-mt-24">
          {realAgent ? (
            <TryToby agentId={realAgent} variables={variables} />
          ) : (
            <div className="rounded-[28px] bg-bottle p-6 text-white">
              <p className="sign text-2xl">Probar a Toby</p>
              <p className="mt-2 text-sm text-white/75">
                Cuando el agente esté creado en ElevenLabs podrás hablar con él desde aquí. Configura <code className="rounded bg-white/10 px-1">ELEVENLABS_API_KEY</code> y termina el onboarding (ver <code className="rounded bg-white/10 px-1">agents/README.md</code>).
              </p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
