# Changelog

## Fase 0 — Base

- Next.js 16 (App Router, TypeScript estricto) con pnpm, Tailwind v4 y shadcn/ui con los tokens de Toby (paper, bottle, aqua, signal, chips de resultado) y la fuente Archivo con eje de ancho.
- Supabase: `supabase init`, clientes de servidor, navegador y admin (`server-only`), `proxy.ts` que refresca la sesión y protege el panel.
- `lib/env.ts` + `lib/env.server.ts`: validación con Zod; secretos obligatorios en producción; `requireServerEnv` para integraciones.
- `CLAUDE.md`, `.env.example`, ESLint sin `any`, Vitest, Playwright y CI (typecheck, lint, test, build).
