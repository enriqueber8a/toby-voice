# Producción (Fase 7)

## Ambientes
| Ambiente | App (Vercel) | Base (Supabase) | ElevenLabs / Twilio |
|---|---|---|---|
| dev | `pnpm dev` | local (`pnpm db:start`) | widget del navegador / túnel |
| staging | Preview o rama `staging` | proyecto Supabase de staging | agente + número de staging |
| prod | `main` | proyecto Supabase de prod (`mjsiyxphoeazsnjmcoez`) | agentes + números reales |

## Pasos
1. **Supabase:** `supabase link --project-ref <ref>` y `supabase db push` (aplica `supabase/migrations`). **No** uses el seed en staging/prod.
2. **Vercel:** importa el repo, define todas las variables de `.env.example` por ambiente (`APP_BASE_URL` con el dominio de ese ambiente) y despliega.
3. **ElevenLabs:** `pnpm elevenlabs:setup` con `APP_BASE_URL` del ambiente; configura los webhooks de la cuenta (ver `agents/README.md`).
4. **Twilio:** plantillas de WhatsApp aprobadas (`TWILIO_TEMPLATE_*`), Messaging Service, y en el número de WhatsApp:
   - *A message comes in* → `APP_BASE_URL/api/webhooks/twilio/inbound`
   - Los envíos ya mandan `statusCallback` a `/api/webhooks/twilio/status`.
5. **Cron:** `vercel.json` corre `/api/cron/reminders` cada 15 min (plan Pro). Vercel envía `Authorization: Bearer <CRON_SECRET>`.
6. **Google:** OAuth client tipo "Web" con redirect `APP_BASE_URL/api/google/callback`; habilita Google Calendar API.
7. **Monitoreo:** `GET /api/health` para uptime. Errores de servidor en JSON (`instrumentation.ts → onRequestError`).

## Pendiente (requiere cuentas o decisión con costo)
- **Sentry:** `pnpm add @sentry/nextjs` + `SENTRY_DSN`, y llamar a `Sentry.captureRequestError` dentro de `onRequestError`. No se instaló para no agregar dependencia sin DSN.
- **Facturación (Stripe):** planes `trial` / `basico` / `pro` ya existen en `businesses.plan` y `monthly_minutes_limit`. Falta Stripe Checkout + webhook que actualice plan y límite.
- **Límites por plan:** implementados (minutos del mes; al llegar al 100 % Toby solo toma recados y transfiere). Ajusta `PLAN_MINUTES` en `lib/usage.ts`.
- **Costo por negocio:** la página **Uso** muestra minutos, llamadas y créditos de ElevenLabs por mes. Para pesos, multiplicar créditos por el precio de tu plan de ElevenLabs y sumar Twilio.
