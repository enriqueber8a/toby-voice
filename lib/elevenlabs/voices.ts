import "server-only";
import { getServerEnv } from "@/lib/env.server";

/**
 * Voces disponibles en la cuenta (GET /v1/voices). Se filtran las de español.
 * https://elevenlabs.io/docs/api-reference/voices/search
 * Sin API key devuelve [] y el panel solo muestra la voz por defecto.
 */
export type Voice = { id: string; name: string; previewUrl: string | null; description: string };

type ApiVoice = { voice_id: string; name: string; preview_url?: string | null; labels?: Record<string, string>; description?: string | null };

export async function listSpanishVoices(): Promise<Voice[]> {
  const key = getServerEnv().ELEVENLABS_API_KEY;
  if (!key) return [];
  try {
    const res = await fetch("https://api.elevenlabs.io/v1/voices", { headers: { "xi-api-key": key }, next: { revalidate: 3600 } });
    if (!res.ok) return [];
    const json = (await res.json()) as { voices?: ApiVoice[] };
    return (json.voices ?? [])
      .filter((v) => /spanish|español|latin|mex/i.test(JSON.stringify(v.labels ?? {}) + (v.description ?? "") + v.name))
      .slice(0, 12)
      .map((v) => ({
        id: v.voice_id,
        name: v.name,
        previewUrl: v.preview_url ?? null,
        description: [v.labels?.gender, v.labels?.accent, v.labels?.age].filter(Boolean).join(" · "),
      }));
  } catch {
    return [];
  }
}
