# Changelog

## Fase 7 — Producción (lo que no requiere cuentas)

- Límites de minutos por plan (`lib/usage.ts`): al llegar al 100 % del mes, el webhook de inicio pone `service_mode = solo_recados`, el prompt lo respeta y el servidor rechaza las tools de agenda con un `say` amable (recados y dudas siguen). Aviso en el inicio del panel.
- Página **Uso**: minutos, llamadas, citas y créditos de ElevenLabs por mes (últimos 6).
- `GET /api/health` para monitoreo y errores de servidor en JSON (`onRequestError`), listo para conectar Sentry.
- `docs/PRODUCCION.md` (staging/prod, Vercel, Supabase, ElevenLabs, Twilio, cron, Google; pendientes Sentry y Stripe) y `docs/SEGURIDAD.md` (checklist de la sección 9 con evidencia).
- README reescrito.
- Accesibilidad: pruebas axe (WCAG 2 AA) en landing, auth y las 7 pantallas del panel, escritorio y móvil; se corrigieron contrastes (rosa y aqua de texto, blancos tenues) y la región desplazable de la agenda.

## Fase 6 — Mensajería y calendario

- `lib/messaging.ts`: WhatsApp con plantillas aprobadas (ContentSid + ContentVariables) y respaldo por SMS; cada envío queda en `notifications` (idempotente por cita y tipo).
- Plantillas `cita_confirmada`, `recordatorio`, `recado_dueno` (`lib/messaging-templates.ts`).
- Confirmación al agendar (llamada o panel) y reenvío al reprogramar; aviso al dueño por recado o queja; todo con `after()`, sin latencia en la llamada.
- `GET /api/cron/reminders` (Vercel Cron cada 15 min, `Bearer CRON_SECRET`): recordatorios 24 h y 2 h antes.
- `POST /api/webhooks/twilio/inbound`: respuestas CONFIRMAR / CANCELAR / BAJA con firma de Twilio, respuesta TwiML.
- Google Calendar por estilista (REST + OAuth): conectar desde Negocio, elegir calendario por persona, las citas se copian/actualizan/borran y los eventos de Google bloquean horarios (con tiempo límite de 700 ms). Migración 0004 (`google_connections`, `appointments.google_event_id`).
- Pruebas: 9 de mensajería contra BD (idempotencia, fallos, recordatorios por ventana, cron, respuestas entrantes, aviso al dueño) + plantillas y state de OAuth.

## Fase 5 — Panel y onboarding

- Landing con aviso de grabación y `/privacidad` (aviso LFPDPPP, plantilla a revisar por un abogado).
- Auth del dueño: `/login`, `/registro`, `/auth/confirm`, cerrar sesión; selector de negocio si tiene varios (la cookie solo elige entre membresías reales).
- Panel (`app/(panel)`), móvil primero, barra lateral verde botella y navegación inferior en celular:
  - **Inicio**: llamadas hoy, citas de Toby, ingresos estimados, minutos del mes vs. límite, últimas llamadas con chip de resultado, recados y citas de hoy.
  - **Llamadas**: filtros por rango/resultado/búsqueda; detalle con resumen, audio (si hay), transcripción tipo chat, datos extraídos, evaluación y cita vinculada.
  - **Agenda**: día por estilista y semana; distintivo para citas de Toby; marcar atendida/no vino/cancelar; agendar a mano con el mismo motor de disponibilidad.
  - **Recados**: pendientes/atendidos, llamar y marcar.
  - **Agente**: voz (lista y "escuchar" con API key), saludo, tono, dirección, políticas, transferencia, aviso de grabación, retención; FAQ; **Probar a Toby** con el widget web.
  - **Negocio**: servicios con alias, equipo con servicios y horario propio, horario del negocio, días cerrados.
- **Onboarding en 5 pasos** con servicios sugeridos por giro; al terminar crea el agente y asigna el número si hay credenciales.
- E2E (Playwright, escritorio y móvil): onboarding completo, recorrido del panel, login fallido, redirección sin sesión.

## Fase 4 — Teléfono (preparado; falta la prueba con número real)

- `lib/twilio.ts`: validación de `X-Twilio-Signature` con el helper oficial y URL pública detrás de proxy.
- `POST /api/webhooks/twilio/status`: estado de entrega de WhatsApp/SMS → `notifications.status` (probado con firmas del SDK).
- `lib/forwarding.ts`: códigos de desvío GSM (no contesta, ocupado, apagado, siempre) para el onboarding.
- Transferencia a humano vía `transfer_to_number` a `{{transfer_phone}}` y recados con `take_message` (de las fases 2 y 3).
- `docs/TELEFONO.md`: compra/importación del número, desvío y checklist de la prueba real con los 8 escenarios.

## Fase 3 — Agente ElevenLabs

- Prompt `agents/prompts/system_prompt.es.md` (Toby), plantillas por giro y los 8 escenarios de prueba de conversación.
- `lib/elevenlabs/tool-definitions.ts`: las 7 webhook tools en formato de la API; los datos de contexto (`business_id`, `system__caller_id`, `system__conversation_id`, `system__agent_id`) van como `dynamic_variable`, no los llena el LLM. Prueba de paridad con los esquemas Zod.
- `lib/elevenlabs/agent-config.ts`: cuerpo de "crear agente" con tipos del SDK (saludo `{{greeting}}`, español + inglés, temperatura 0.3, 10 min, silencio 8 s, `end_call`, `language_detection`, `transfer_to_number` a `{{transfer_phone}}`, datos a recolectar, criterios de evaluación, retención de audio).
- `POST /api/webhooks/elevenlabs/init`: resuelve negocio por número llamado/agente, reconoce cliente recurrente y devuelve las variables dinámicas (< 500 ms medido); registra el inicio de la llamada con `after()`.
- `POST /api/webhooks/elevenlabs/post-call`: verifica `ElevenLabs-Signature` (HMAC-SHA256 `t.body`, compatible con `constructEvent` del SDK, tiempo constante, rechaza timestamps viejos/futuros) antes de todo; guarda la llamada idempotente por `conversation_id`, vincula la cita y el cliente, deduce el resultado; avisa al dueño si hubo recado o queja.
- Provisión: `lib/elevenlabs/client.ts` + scripts `elevenlabs:setup`, `elevenlabs:provision`, `elevenlabs:build`.
- Migración 0003: `calls.cost_credits`, `termination_reason`, `language`, `event_timestamp`, `customer_id`.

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
