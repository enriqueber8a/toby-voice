# Changelog

## Fase 2 — Herramientas del agente

- `POST /api/agent/tools/[tool]`: `check_availability`, `create_booking`, `find_booking`, `reschedule_booking`, `cancel_booking`, `get_business_info`, `take_message`.
- Auth `Authorization: Bearer <AGENT_TOOL_SECRET>` (comparación en tiempo constante), rate limit por IP (120/min) y por negocio (300/min), validación Zod, respuestas cortas con `say` y `Server-Timing`.
- Privacidad: buscar, mover y cancelar citas solo con el número de quien llama.
- Efectos (WhatsApp, avisos) con `after()` para no sumar latencia.
- `pnpm tools:try [url] [--reservar]`: prueba las tools contra local o un túnel. Medido en local: 50–110 ms por tool.
- 11 pruebas de integración de las tools (auth, validación, flujo completo, alternativas, privacidad, < 1.5 s).

## Fase 1 — Datos y disponibilidad

- Migraciones: esquema de la sección 5 con FK compuestas por negocio, dominio `e164`, restricción de exclusión `appointments_no_overlap` (incluye buffer vía `blocked_until`) y RLS en todas las tablas con permisos por columna.
- `create_business()` para el onboarding (crea negocio, membresía de dueño y horario por defecto).
- Seed "Barbería Don Chuy" (3 barberos, 6 servicios con alias, horarios, festivos, FAQ, clientes, citas y llamadas de ejemplo) + "Estética Luz" para probar aislamiento.
- `lib/availability.ts`: motor puro (43 pruebas: cierres, buffers, medianoche, horario de verano, traslapes, anticipación, parte del día, horizonte).
- `lib/service-match.ts`: resolución difusa de servicios y staff (alias + palabras + trigramas).
- `lib/booking.ts`: disponibilidad, reserva atómica con alternativas, buscar, reprogramar y cancelar.
- `lib/speech.ts` y `lib/phone.ts`: horas y precios dichos en voz ("a las cuatro y media de la tarde", "doscientos cincuenta pesos") y normalización E.164.
- `pnpm test:db`: 43 pruebas contra Supabase local (RLS entre negocios, exclusión, 5 reservas simultáneas → 1 gana).

## Fase 0 — Base

- Next.js 16 (App Router, TypeScript estricto) con pnpm, Tailwind v4 y shadcn/ui con los tokens de Toby (paper, bottle, aqua, signal, chips de resultado) y la fuente Archivo con eje de ancho.
- Supabase: `supabase init`, clientes de servidor, navegador y admin (`server-only`), `proxy.ts` que refresca la sesión y protege el panel.
- `lib/env.ts` + `lib/env.server.ts`: validación con Zod; secretos obligatorios en producción; `requireServerEnv` para integraciones.
- `CLAUDE.md`, `.env.example`, ESLint sin `any`, Vitest, Playwright y CI (typecheck, lint, test, build).
