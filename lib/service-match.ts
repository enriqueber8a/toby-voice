/**
 * Resolución difusa de servicios: "un fade", "degradado", "corte de caballero",
 * "me quiero pintar las canas" → servicio del negocio.
 *
 * Estrategia (en orden):
 *   1. Coincidencia exacta normalizada con nombre o alias.
 *   2. El texto contiene un alias/nombre completo (palabras enteras); gana el más largo.
 *   3. Similitud de trigramas (igual que pg_trgm) contra nombre y alias.
 * Se hace en TypeScript porque cada negocio tiene pocas decenas de servicios y
 * así se prueba sin base de datos (ver DECISIONES.md).
 */

export type MatchableService = { id: string; name: string; aliases: readonly string[] };

export type ServiceMatch<T extends MatchableService> =
  | { kind: "match"; service: T; score: number }
  | { kind: "ambiguous"; candidates: T[] }
  | { kind: "none" };

const STOPWORDS = new Set([
  "un", "una", "unos", "unas", "el", "la", "los", "las", "de", "del", "para", "por", "con", "y", "o",
  "me", "mi", "quiero", "quisiera", "hacer", "hacerme", "cita", "servicio", "favor", "al", "a", "en",
]);

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9ñ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function contentWords(text: string): string {
  return normalize(text)
    .split(" ")
    .filter((w) => w && !STOPWORDS.has(w))
    .join(" ");
}

/** Trigramas al estilo pg_trgm: cada palabra con dos espacios al inicio y uno al final. */
export function trigrams(text: string): Set<string> {
  const out = new Set<string>();
  for (const word of normalize(text).split(" ").filter(Boolean)) {
    const padded = `  ${word} `;
    for (let i = 0; i < padded.length - 2; i++) out.add(padded.slice(i, i + 3));
  }
  return out;
}

export function similarity(a: string, b: string): number {
  const ta = trigrams(a);
  const tb = trigrams(b);
  if (ta.size === 0 || tb.size === 0) return 0;
  let shared = 0;
  for (const t of ta) if (tb.has(t)) shared++;
  return shared / (ta.size + tb.size - shared);
}

function containsPhrase(haystack: string, needle: string): boolean {
  return needle.length > 0 && ` ${haystack} `.includes(` ${needle} `);
}

export function matchService<T extends MatchableService>(
  query: string,
  services: readonly T[],
  threshold = 0.3,
): ServiceMatch<T> {
  const q = normalize(query);
  const qContent = contentWords(query);
  if (!q || services.length === 0) return { kind: "none" };

  const terms = (s: T) => [s.name, ...s.aliases].map(normalize).filter(Boolean);

  // 1. exacta
  const exact = services.filter((s) => terms(s).some((t) => t === q || t === qContent));
  if (exact.length === 1) return { kind: "match", service: exact[0]!, score: 1 };
  if (exact.length > 1) return { kind: "ambiguous", candidates: exact };

  // 2. palabras: gana el servicio que cubre más palabras de la consulta;
  //    desempata el término mejor cubierto ("corte" > "corte infantil" para "un corte").
  const qWords = new Set(qContent.split(" ").filter(Boolean));
  const wordScored = services
    .map((s) => {
      const termWords = terms(s).map((t) => contentWords(t).split(" ").filter(Boolean));
      const all = new Set(termWords.flat());
      const hits = [...qWords].filter((w) => all.has(w)).length;
      const coverage = Math.max(
        0,
        ...termWords.map((ws) => (ws.length ? ws.filter((w) => qWords.has(w)).length / ws.length : 0)),
      );
      return { service: s, hits, coverage };
    })
    .filter((x) => x.hits > 0)
    .sort((a, b) => b.hits - a.hits || b.coverage - a.coverage);
  const w0 = wordScored[0];
  if (w0) {
    const tied = wordScored.filter((x) => x.hits === w0.hits && x.coverage === w0.coverage);
    return tied.length === 1
      ? { kind: "match", service: w0.service, score: 0.9 }
      : { kind: "ambiguous", candidates: tied.map((x) => x.service) };
  }

  // 3. trigramas
  const scored = services
    .map((s) => ({
      service: s,
      score: Math.max(...terms(s).map((t) => Math.max(similarity(qContent || q, t), similarity(q, t)))),
    }))
    .sort((a, b) => b.score - a.score);
  const top = scored[0];
  if (!top || top.score < threshold) return { kind: "none" };
  const close = scored.filter((x) => top.score - x.score < 0.05 && x.score >= threshold);
  if (close.length > 1) return { kind: "ambiguous", candidates: close.map((x) => x.service) };
  return { kind: "match", service: top.service, score: top.score };
}

/** Lo mismo para nombres de staff ("con Chuy", "el Beto"). */
export function matchStaff<T extends { id: string; name: string }>(query: string, staff: readonly T[]): T | null {
  const q = normalize(query);
  if (!q) return null;
  const exact = staff.find((s) => normalize(s.name) === q || containsPhrase(q, normalize(s.name)));
  if (exact) return exact;
  const first = staff.find((s) => normalize(s.name).split(" ")[0] === q.split(" ").filter((w) => !STOPWORDS.has(w))[0]);
  if (first) return first;
  const scored = staff.map((s) => ({ s, score: similarity(q, s.name) })).sort((a, b) => b.score - a.score);
  return scored[0] && scored[0].score >= 0.35 ? scored[0].s : null;
}
