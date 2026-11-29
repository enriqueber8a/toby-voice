# Toby — recepcionista IA por voz

Especificación completa: [`docs/INSTRUCCIONES_CLAUDE_CODE.md`](docs/INSTRUCCIONES_CLAUDE_CODE.md) (el documento dice "Lía"; el producto se llama **Toby**). Desviaciones: [`docs/DECISIONES.md`](docs/DECISIONES.md).

@AGENTS.md

## Qué es
Multi-negocio: cada negocio tiene su número Twilio, su agente de ElevenLabs, su agenda y su panel. El agente llama a nuestras server tools (`/api/agent/tools/*`) para consultar disponibilidad y agendar.

## Comandos
- `pnpm dev` · `pnpm build`
- `pnpm typecheck` · `pnpm lint` · `pnpm test` (unitarias, sin BD)
- `pnpm db:start` · `pnpm db:reset` (migraciones + seed "Barbería Don Chuy") · `pnpm db:types`
- `pnpm test:db` (RLS, booking y endpoints contra Supabase local)
- `pnpm test:e2e` (Playwright)
- `pnpm tools:try` (llama a las server tools en local)

## Reglas
- Next.js 16: `proxy.ts` (antes middleware). Lee `node_modules/next/dist/docs/` ante dudas.
- Nada de `any`. Zod en toda entrada (webhooks, tools, server actions).
- Service role solo en `lib/supabase/admin.ts`; los endpoints sin usuario filtran SIEMPRE por `business_id` resuelto en el servidor.
- Todo lo que oye o lee el cliente final: español de México, amable y breve.
- No inventar campos de las APIs de ElevenLabs/Twilio: verificar en docs y citar la URL en un comentario.
- Si algo cuesta dinero (números, plantillas, planes): detenerse y preguntar.
- Commit por fase/tarea; actualizar `CHANGELOG.md` y `docs/DECISIONES.md`.
