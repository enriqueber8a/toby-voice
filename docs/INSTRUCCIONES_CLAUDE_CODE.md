# Lía — Recepcionista IA por voz para peluquerías y negocios con recepción

> **Para Claude Code:** este documento es la especificación completa del proyecto. Léelo entero antes de escribir código. Trabaja **por fases** (sección 12), en *plan mode* al inicio de cada fase, y no avances a la siguiente fase hasta que pasen los criterios de aceptación de la actual. Si algo de la API de ElevenLabs o Twilio no coincide con lo que aquí se describe, **la documentación oficial manda**: consulta `https://elevenlabs.io/docs/llms.txt` y ajusta, dejando nota en `docs/DECISIONES.md`.

---

## 1. Qué estamos construyendo

Una **contestadora / recepcionista con IA** que atiende llamadas telefónicas de un negocio (primer nicho: peluquerías y barberías; después: estéticas, spas, consultorios, talleres, cualquier negocio con recepcionista). La IA:

1. Contesta el teléfono 24/7 con voz natural en español (ElevenLabs).
2. Agenda, reprograma y cancela citas consultando disponibilidad real.
3. Responde preguntas frecuentes (precios, horarios, dirección, servicios, políticas).
4. Reconoce a clientes recurrentes por su número.
5. Transfiere a un humano cuando el cliente lo pide o la IA no puede resolver.
6. Toma recados cuando no puede transferir.
7. Envía confirmación por WhatsApp/SMS y recordatorios antes de la cita.
8. Registra cada llamada (transcripción, resumen, resultado) en un panel web para el dueño.

Producto **multi-negocio (multi-tenant)**: un solo sistema, muchos negocios, cada uno con su número, su agente, su agenda y su panel.

---

## 2. Mapa del sistema (flujo de una llamada)

```
 ┌────────────┐   llama    ┌──────────────┐  audio en   ┌─────────────────────────────┐
 │  Cliente   │──────────▶ │ Número Twilio │───────────▶ │  Agente ElevenLabs (ElevenAgents) │
 │ (teléfono) │◀────────── │  (por negocio)│◀─────────── │  STT → LLM → TTS (voz)       │
 └────────────┘  voz IA    └──────────────┘  tiempo real └──────────────┬──────────────┘
                                                                     │
               ① al iniciar: webhook de inicio de conversación       │  ② durante: server tools (webhooks)
                  → devuelve variables dinámicas                     │     check_availability, create_booking…
                    (nombre cliente, negocio, horario hoy)           ▼
                                                     ┌──────────────────────────────┐
                                                     │  Backend Lía (Next.js API)    │
                                                     │  /api/agent/*  /api/webhooks/* │
                                                     └───────┬───────────┬──────────┘
                                                             │           │
                                   ┌─────────────────────────┘           └───────────────┐
                                   ▼                                                     ▼
                       ┌──────────────────────┐                             ┌──────────────────────┐
                       │ Supabase (Postgres)  │                             │ Google Calendar       │
                       │ negocios, servicios, │◀──── sincronización ──────▶ │ (opcional, por        │
                       │ staff, citas, llamadas│                             │  estilista)           │
                       └──────────┬───────────┘                             └──────────────────────┘
                                  │
          ③ al terminar: webhook post-llamada (transcripción, resumen, datos extraídos)
                                  │
                  ┌───────────────┼──────────────────────┐
                  ▼               ▼                      ▼
        ┌────────────────┐ ┌──────────────┐   ┌──────────────────────┐
        │ WhatsApp / SMS │ │ Panel web    │   │ Recordatorio 24 h /  │
        │ confirmación   │ │ del dueño    │   │ 2 h antes (cron)     │
        └────────────────┘ └──────────────┘   └──────────────────────┘

  Escape a humano: herramienta de sistema "transfer_to_number" → celular del negocio.
  Si nadie contesta → take_message → aviso por WhatsApp al dueño.
```

---

## 3. Stack técnico

| Capa | Tecnología | Notas |
|---|---|---|
| Voz / agente | **ElevenLabs Agents Platform (ElevenAgents)** | STT + LLM + TTS + turn-taking gestionados por ElevenLabs. Usar voz en español latino de baja latencia. |
| Telefonía | **Twilio** (integración nativa con ElevenLabs) | Se importa el número en el dashboard/API de ElevenLabs con Account SID + Auth Token; ElevenLabs configura los webhooks de voz. |
| Agentes como código | **ElevenLabs CLI** (`npx -y @elevenlabs/cli@latest`) | La configuración del agente vive en el repo (`agents/`), versionada. |
| App web + API | **Next.js (App Router) + TypeScript** | Panel, onboarding, y endpoints para las herramientas del agente. |
| BD + Auth | **Supabase** (Postgres + Auth + RLS) | Row Level Security por `business_id`. |
| Mensajería | **Twilio WhatsApp / SMS** | Plantillas aprobadas de WhatsApp para confirmación y recordatorio. |
| Calendario | Agenda interna (fuente de verdad) + **Google Calendar** opcional | Empezar con agenda interna; Google Calendar en fase 6. |
| Jobs | Vercel Cron o Supabase `pg_cron` | Recordatorios y limpieza. |
| Deploy | **Vercel** (app) + Supabase Cloud | Ambientes: `dev`, `staging`, `prod`. |
| UI | Tailwind CSS + shadcn/ui | Seguir el sistema visual del diseño (sección 11). |
| Validación | Zod | Validar **todas** las entradas de webhooks. |
| Tests | Vitest + Playwright | Más pruebas de conversación con las herramientas de testing de ElevenLabs. |

SDKs: `@elevenlabs/elevenlabs-js` (servidor), `twilio`, `@supabase/supabase-js`, `googleapis`.

---

## 4. Estructura del repositorio

```
lia/
├── CLAUDE.md                     # resumen corto de este doc + comandos (créalo en la fase 0)
├── docs/
│   ├── INSTRUCCIONES_CLAUDE_CODE.md   # este archivo
│   └── DECISIONES.md             # registro de decisiones técnicas
├── agents/                       # configuración del agente ElevenLabs (CLI)
│   ├── templates/peluqueria.json
│   ├── templates/generico.json
│   └── prompts/system_prompt.es.md
├── app/
│   ├── (marketing)/page.tsx      # landing
│   ├── (auth)/login/…
│   ├── (panel)/dashboard/…       # resumen del día
│   ├── (panel)/llamadas/…        # historial + transcripciones
│   ├── (panel)/agenda/…          # calendario de citas
│   ├── (panel)/agente/…          # voz, saludo, reglas, FAQ
│   ├── (panel)/negocio/…         # servicios, staff, horarios
│   ├── onboarding/…              # asistente de alta en 5 pasos
│   └── api/
│       ├── agent/tools/[tool]/route.ts     # server tools del agente
│       ├── webhooks/elevenlabs/init/route.ts
│       ├── webhooks/elevenlabs/post-call/route.ts
│       ├── webhooks/twilio/status/route.ts
│       └── cron/reminders/route.ts
├── lib/
│   ├── availability.ts           # motor de disponibilidad (núcleo, muy testeado)
│   ├── booking.ts
│   ├── elevenlabs.ts             # cliente + provisión de agentes
│   ├── twilio.ts
│   ├── messaging.ts              # WhatsApp/SMS
│   ├── security.ts               # verificación HMAC / tokens
│   └── tenant.ts                 # resolver negocio por número / agent_id
├── supabase/
│   ├── migrations/
│   └── seed.sql                  # "Barbería Don Chuy" de ejemplo
└── tests/
```

---

## 5. Modelo de datos (Supabase / Postgres)

Todas las tablas (excepto `businesses`) llevan `business_id uuid not null` + RLS.

```sql
businesses (
  id uuid pk, name text, vertical text check (vertical in ('peluqueria','barberia','spa','consultorio','otro')),
  timezone text default 'America/Tijuana', phone_e164 text,      -- número Twilio asignado
  transfer_phone_e164 text,                                        -- celular del dueño/recepción
  address text, maps_url text, language text default 'es-MX',
  elevenlabs_agent_id text, voice_id text,
  greeting text, policies text,                                    -- cancelación, retrasos, anticipos
  plan text default 'trial', created_at timestamptz
)
business_hours (business_id, weekday int 0-6, opens time, closes time, closed bool)
business_closures (business_id, date, reason)                     -- días festivos/vacaciones
staff (id, business_id, name, active bool, google_calendar_id text null)
staff_hours (staff_id, weekday, opens, closes)
services (id, business_id, name, duration_min int, price_mxn numeric, buffer_min int default 0,
          active bool, aliases text[])                            -- "fade","degradado","desvanecido"
staff_services (staff_id, service_id)
customers (id, business_id, name, phone_e164, notes, last_visit_at, visits int default 0,
           unique(business_id, phone_e164))
appointments (id, business_id, customer_id, staff_id, service_id, starts_at timestamptz, ends_at timestamptz,
              status text check (status in ('booked','confirmed','cancelled','no_show','completed')),
              source text default 'ai_call', conversation_id text, created_at)
              -- restricción de exclusión para impedir traslapes por staff:
              -- EXCLUDE USING gist (staff_id WITH =, tstzrange(starts_at, ends_at) WITH &&) WHERE (status in ('booked','confirmed'))
calls (id, business_id, conversation_id text unique, caller_e164, started_at, duration_s int,
       outcome text check (outcome in ('booked','rescheduled','cancelled','info','message','transferred','abandoned','spam')),
       summary text, transcript jsonb, audio_url text null, sentiment text, cost_usd numeric)
messages_taken (id, business_id, call_id, caller_name, caller_e164, body, handled bool)
faq (id, business_id, question, answer)
notifications (id, business_id, appointment_id, channel text, kind text, sent_at, status)
users_businesses (user_id, business_id, role text check (role in ('owner','staff')))
```

---

## 6. Configuración del agente ElevenLabs

### 6.1 Ajustes base
- **Idioma:** español (es). Voz: elegir 2–3 voces femeninas y 2 masculinas de español latino de la Voice Library; el dueño escoge en el onboarding. Probar latencia; preferir el modelo TTS de menor latencia que suene natural.
- **LLM:** uno rápido con buen *tool calling*. Temperatura baja (0.3).
- **Primer mensaje:** `{{greeting}}` (por defecto: *"¡Hola! Gracias por llamar a {{business_name}}, te atiende Lía. ¿En qué te puedo ayudar?"*).
- **Turn-taking:** permitir interrupciones; *timeout* de silencio ~8 s → "¿Sigues ahí?" → a los 2 intentos, despedirse y `end_call`.
- **Duración máxima de llamada:** 10 min.
- **Herramientas de sistema:** `end_call`, `transfer_to_number` (a `{{transfer_phone}}`), detección de idioma (para responder en inglés si el cliente habla inglés — útil en Tijuana).
- **Recolección de datos (data collection) post-llamada:** `outcome`, `customer_name`, `service_requested`, `appointment_datetime`, `wants_human` (bool), `complaint` (bool).
- **Evaluación:** criterios "¿Se resolvió la intención?", "¿Confirmó fecha/hora antes de agendar?", "¿Inventó información?".

### 6.2 Variables dinámicas (llenadas por el webhook de inicio)
`business_name, business_id, greeting, today_date, now_time, timezone, hours_today, address, transfer_phone, caller_phone, customer_name (vacío si es nuevo), customer_last_service, services_list (resumen corto)`.

### 6.3 Prompt de sistema — `agents/prompts/system_prompt.es.md`

```markdown
# Rol
Eres Lía, la recepcionista de {{business_name}}. Hablas por teléfono, en español mexicano, con calidez y
eficiencia, como una recepcionista experimentada. Hoy es {{today_date}}, son las {{now_time}} ({{timezone}}).

# Estilo
- Frases cortas (máx. 2 oraciones por turno). Es una llamada, no un chat.
- Nada de listas largas: ofrece como máximo 3 opciones de horario.
- Di las horas de forma natural: "a las cuatro y media de la tarde", no "16:30".
- Di precios así: "doscientos cincuenta pesos".
- Si el cliente es recurrente ({{customer_name}} no está vacío), salúdalo por su nombre.

# Lo que puedes hacer
1. Agendar, mover o cancelar citas — SIEMPRE con las herramientas, nunca inventes disponibilidad.
2. Responder dudas del negocio usando solo la información proporcionada o la base de conocimiento.
3. Tomar un recado.
4. Transferir a una persona.

# Flujo para agendar
1. Pregunta qué servicio quiere (si duda, sugiere según lo que describe).
2. Pregunta si prefiere a alguien del equipo (opcional).
3. Pregunta día / horario preferido → usa check_availability.
4. Ofrece hasta 3 opciones.
5. Pide nombre (si no lo tienes) y confirma el número {{caller_phone}} para WhatsApp.
6. REPITE el resumen: servicio, con quién, día y hora, precio. Espera un "sí" explícito.
7. Solo entonces llama a create_booking. Confirma que le llegará un WhatsApp.

# Reglas duras
- Nunca inventes precios, horarios, servicios ni nombres de staff.
- Si una herramienta falla, discúlpate, ofrece tomar un recado o transferir.
- Si piden hablar con una persona, o hay una queja, o una emergencia → transfer_to_number.
- No des consejos médicos. No proceses pagos. No pidas datos de tarjeta.
- Si la llamada es spam o venta, despídete amablemente y termina la llamada.
- Al inicio, si la ley/configuración lo exige, avisa: "Esta llamada puede ser grabada para mejorar el servicio."

# Información del negocio
Horario de hoy: {{hours_today}}. Dirección: {{address}}.
Servicios: {{services_list}}
```

### 6.4 Server tools (webhooks que el agente llama)

Todas: `POST https://<dominio>/api/agent/tools/<nombre>`, header `Authorization: Bearer <AGENT_TOOL_SECRET>` (configurado como secreto en ElevenLabs), body JSON validado con Zod, respuesta JSON **corta** pensada para ser leída por el LLM (incluir un campo `say` con texto sugerido). `business_id` llega como variable dinámica. Timeout objetivo < 1.5 s (la latencia se nota en voz).

| Tool | Descripción para el LLM | Parámetros | Respuesta |
|---|---|---|---|
| `check_availability` | Busca horarios libres para un servicio en una fecha o rango. Úsala antes de ofrecer horarios. | `service` (texto libre, se resuelve con `aliases`), `date_from` (ISO), `date_to` (ISO, opcional), `staff_name` (opcional), `part_of_day` (`mañana`/`tarde`/`noche`, opcional) | `{ service_id, service_name, duration_min, price_mxn, slots: [{start, staff_id, staff_name}] (máx 5), say }` |
| `create_booking` | Crea la cita SOLO tras confirmación explícita del cliente. | `service_id, staff_id, start, customer_name, customer_phone` | `{ ok, appointment_id, say }` o `{ ok:false, reason:'slot_taken', alternatives:[…] }` |
| `find_booking` | Encuentra las próximas citas del cliente que llama. | `customer_phone` | `{ appointments: [{id, service, staff, start}] }` |
| `reschedule_booking` | Mueve una cita existente. | `appointment_id, new_start, staff_id?` | `{ ok, say }` |
| `cancel_booking` | Cancela una cita; informa la política de cancelación. | `appointment_id, reason?` | `{ ok, say }` |
| `get_business_info` | Datos actualizados: precios, horarios, festivos, políticas, dirección. | `topic` (`precios`/`horarios`/`ubicacion`/`politicas`/`servicios`/`otro`) | `{ answer }` |
| `take_message` | Deja un recado para el negocio cuando no se puede resolver o transferir. | `caller_name, message, callback_phone` | `{ ok, say }` → dispara WhatsApp al dueño |

**Reglas del motor de disponibilidad (`lib/availability.ts`)** — es el corazón; cubrir con tests:
- Intersección: horario del negocio ∩ horario del staff ∩ staff que hace ese servicio − citas existentes − cierres − `buffer_min`.
- Granularidad de slots: 15 min. No ofrecer slots en el pasado ni con menos de 30 min de anticipación (configurable).
- Todo cálculo en la zona horaria del negocio; guardar en UTC.
- `create_booking` es atómico: transacción + restricción de exclusión → si choca, devolver alternativas.
- Resolución de servicio difusa: "corte de caballero", "fade", "tinte", "uñas" → `aliases` + similitud (pg_trgm).

### 6.5 Webhooks de ElevenLabs
1. **Inicio de conversación** (`/api/webhooks/elevenlabs/init`): recibe el número que llama y el número llamado (Twilio). Resolver negocio por número llamado, buscar cliente por número que llama, devolver variables dinámicas (6.2). Debe responder rápido (< 500 ms): cachear datos del negocio.
2. **Post-llamada** (`/api/webhooks/elevenlabs/post-call`): **verificar firma HMAC** con el secreto del webhook antes de cualquier cosa; rechazar si falla o si el timestamp es viejo. Guardar en `calls`: transcripción, resumen, datos recolectados, resultado de evaluación, duración, costo. Idempotente por `conversation_id`. Si `outcome=message` o `complaint=true` → notificar al dueño.

### 6.6 Provisión automática (multi-negocio)
Al terminar el onboarding de un negocio, `lib/elevenlabs.ts` debe:
1. Crear el agente desde `agents/templates/<vertical>.json` (prompt + tools + voz elegida + variables).
2. Comprar/asignar un número Twilio (MX o US según el negocio) e importarlo en ElevenLabs asignándolo al agente.
3. Guardar `elevenlabs_agent_id` y `phone_e164` en `businesses`.
4. Mostrar instrucciones para **desviar** el número actual del negocio al número de Lía (desvío si no contesta / si está ocupado / siempre).

---

## 7. Mensajería (WhatsApp / SMS)
- Plantillas (en `lib/messaging.ts`, pendientes de aprobación de Meta):
  - `cita_confirmada`: "¡Listo, {{1}}! Tu cita de {{2}} con {{3}} es el {{4}} a las {{5}} en {{6}}. Responde CANCELAR si no puedes asistir."
  - `recordatorio`: 24 h y 2 h antes.
  - `recado_dueno`: "📞 Recado de {{1}} ({{2}}): {{3}}".
- Respuestas entrantes "CANCELAR" / "CONFIRMAR" → actualizar cita (webhook Twilio).
- Fallback a SMS si WhatsApp falla.

---

## 8. Panel web (lo que ve el dueño)
Seguir el diseño entregado (sección 11). Pantallas:
1. **Inicio:** llamadas hoy, citas agendadas por la IA, ingresos estimados, minutos usados, últimas llamadas con su resultado (chip de color), recados pendientes.
2. **Llamadas:** tabla filtrable; detalle con reproductor de audio, transcripción tipo chat, resumen, datos extraídos, cita vinculada.
3. **Agenda:** vista día/semana por estilista; citas de la IA marcadas con distintivo.
4. **Agente:** voz (con botón "escuchar"), saludo, tono, reglas, FAQ, número de transferencia, **"Probar a Lía"** (widget web de ElevenLabs para hablar con el agente desde el navegador).
5. **Negocio:** servicios (duración, precio, alias), staff y horarios, días cerrados.
6. **Onboarding (5 pasos):** datos del negocio → servicios → equipo y horarios → voz y saludo → número y desvío + llamada de prueba.

---

## 9. Seguridad, privacidad y cumplimiento
- Secretos solo en variables de entorno; nunca en el repo ni en el cliente.
- Verificar HMAC en webhooks de ElevenLabs y firma `X-Twilio-Signature` en webhooks de Twilio.
- Bearer secreto por herramienta; rate-limit por IP y por `business_id`.
- RLS estricto: un dueño jamás ve datos de otro negocio. Test automático que lo pruebe.
- **México (LFPDPPP):** aviso de privacidad visible en la landing y aviso de grabación al inicio de la llamada (configurable por negocio). Retención de audio configurable (por defecto 30 días) usando las políticas de retención de ElevenLabs + borrado propio.
- No almacenar datos de pago. Registrar acciones del agente (auditoría) en `calls`.

### Variables de entorno (`.env.example`)
```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
ELEVENLABS_API_KEY=
ELEVENLABS_WEBHOOK_SECRET=
AGENT_TOOL_SECRET=
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_WHATSAPP_FROM=
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
APP_BASE_URL=
CRON_SECRET=
```

---

## 10. Pruebas
- **Unitarias:** `availability.ts` (≥ 25 casos: cierres, buffers, cambio de horario, medianoche, staff sin servicio, traslapes, zona horaria).
- **Integración:** cada endpoint de tool con payloads válidos e inválidos; webhooks con firma buena/mala; idempotencia.
- **Conversación (ElevenLabs agent testing):** escenarios mínimos:
  1. Cliente nuevo agenda corte para mañana en la tarde.
  2. Cliente recurrente reprograma su cita.
  3. Cliente pide horario ya ocupado → recibe alternativas.
  4. Pregunta de precio de un servicio que no existe → no inventa.
  5. "Quiero hablar con alguien" → transfiere.
  6. Cliente habla en inglés → responde en inglés.
  7. Llamada de spam → termina amablemente.
  8. Cliente cambia de opinión a mitad del flujo.
- **E2E (Playwright):** onboarding completo y panel.
- **Prueba real:** llamada desde un celular al número Twilio de staging antes de cada release.

---

## 11. Diseño visual
Implementar la UI siguiendo el diseño entregado junto con este documento (canvas "Lía — Recepcionista IA (diseño)": landing, panel de inicio, detalle de llamada y mapa del flujo). Concepto visual: **barbería clásica** (verde botella de los sillones de piel, el aqua del desinfectante de peines, rosa de señal para la voz en vivo) y letrero de aparador con tipografía expandida.

| Token | Valor | Uso |
|---|---|---|
| `paper` | `#F2F4EF` | Fondo general |
| `surface` | `#FFFFFF` | Tarjetas, tablas |
| `bottle` | `#0E3B33` | Marca, menú lateral, títulos, botones primarios |
| `ink` | `#11221E` | Texto principal |
| `ink-2` | `#33453F` / `#4E5E59` | Texto secundario |
| `aqua` | `#5FD3D0` (relleno) / `#1A7F84` (texto y líneas) | Ítem activo, distintivo "Lía", progreso |
| `signal` | `#E5487A` | CTA principal, onda de voz, transferencias a humano, foco |
| Estados (chips) | Agendó `#DCF2E3`/`#14532D` · Informó `#DDE7FB`/`#1E3A8A` · Recado `#FCEBD3`/`#7C2D12` · Transfirió `#FBDDE7`/`#831843` | |
| Tipografía | **Archivo** (Google Fonts, eje `wdth` 62–125): títulos 900 con `font-stretch:115–125%`; UI 400–700 al 100% | Una sola familia, el ancho hace el contraste |
| Radios | 999 px botones y chips · 20 px tarjetas · 28 px tarjeta de llamada | |
| Detalle de marca | Onda de barras rosas animada cuando Lía habla (respetar `prefers-reduced-motion`) | |

Accesibilidad: contraste AA, navegación con teclado, estados de foco visibles. Mobile-first: el dueño usa el panel desde el celular entre clientes.

---

## 12. Plan de trabajo por fases

**Fase 0 — Base (½ día)**
Repo, Next.js + TS + Tailwind + shadcn, Supabase local, `CLAUDE.md`, `.env.example`, lint/format, CI con tests.
✅ `npm run dev`, `npm test` y CI en verde.

**Fase 1 — Datos y disponibilidad**
Migraciones (sección 5), RLS, seed "Barbería Don Chuy" (3 barberos, 6 servicios, horarios), `availability.ts` + `booking.ts` con tests.
✅ Tests de disponibilidad pasan; no se pueden crear citas traslapadas ni a nivel BD.

**Fase 2 — Herramientas del agente**
Endpoints de la sección 6.4 con Zod, auth Bearer, respuestas con `say`. Script `scripts/try-tools.ts` para probarlos en local (ngrok/cloudflared para exponerlos).
✅ Todas las tools responden < 1.5 s en local con el seed.

**Fase 3 — Agente ElevenLabs**
Plantilla del agente en `agents/` vía CLI, prompt 6.3, tools registradas, variables dinámicas, webhook de inicio, webhook post-llamada con HMAC. Probar con el widget web antes de usar teléfono.
✅ Desde el navegador se puede agendar una cita real en la BD de dev; la llamada aparece en `calls` con resumen.

**Fase 4 — Teléfono**
Número Twilio importado en ElevenLabs, transferencia a humano, toma de recados, prueba con llamada real.
✅ Los 8 escenarios de la sección 10 funcionan por teléfono.

**Fase 5 — Panel y onboarding**
Pantallas de la sección 8 según diseño; "Probar a Lía"; provisión automática (6.6).
✅ Un negocio nuevo pasa de registro a llamada de prueba exitosa en < 10 min sin tocar código.

**Fase 6 — Mensajería y calendario**
WhatsApp/SMS, recordatorios (cron), respuestas CONFIRMAR/CANCELAR, sincronización Google Calendar por estilista.
✅ Confirmación llega < 30 s tras colgar; recordatorio llega 24 h antes.

**Fase 7 — Producción**
Staging/prod, monitoreo (Sentry), límites de minutos por plan, facturación (Stripe) y métricas de uso/costo por negocio.
✅ Checklist de seguridad (sección 9) completo.

---

## 13. Reglas de trabajo para Claude Code
- Antes de cada fase: lista de archivos a tocar y plan; esperar aprobación.
- Commits pequeños y descriptivos por tarea. No mezclar fases en un commit.
- No inventar endpoints o campos de la API de ElevenLabs/Twilio: verificar en docs y citar el enlace en el código como comentario cuando sea algo no obvio.
- Todo texto que escucha o lee el cliente final va en español de México, amable y breve.
- Si una decisión tiene costo (número Twilio, plantilla de WhatsApp, plan de ElevenLabs), **detente y pregunta**.
- Actualiza `docs/DECISIONES.md` cuando te desvíes de este documento.

## 14. Skills recomendadas para Claude Code
- **frontend-design**: para aplicar el diseño con criterio (tipografía, jerarquía, accesibilidad) al construir el panel y la landing.
- **elevenlabs-agents** (skill comunitaria `jezweb/claude-skills`, revisar antes de instalar): guía de configuración de agentes, tools y errores comunes de la plataforma.
- **webapp-testing / Playwright**: para las pruebas E2E del onboarding y el panel.
- Crear una skill propia `lia-nuevo-vertical` cuando se agregue un nuevo giro (spa, consultorio): plantilla de agente + servicios semilla + prompt.

## 15. Referencias
- ElevenLabs Agents — índice de docs: https://elevenlabs.io/docs/llms.txt
- Visión general de la plataforma: https://elevenlabs.io/docs/eleven-agents/overview
- Tools: https://elevenlabs.io/docs/eleven-agents/customization/tools
- Personalización / variables dinámicas: https://elevenlabs.io/docs/eleven-agents/customization/personalization
- Integración nativa con Twilio: https://elevenlabs.io/docs/eleven-agents/phone-numbers/twilio-integration/native-integration
- Testing de agentes: https://elevenlabs.io/docs/eleven-agents/customization/agent-testing
- CLI (agentes como código): https://elevenlabs.io/docs/eleven-agents/operate/cli
- Privacidad y retención: https://elevenlabs.io/docs/eleven-agents/customization/privacy
