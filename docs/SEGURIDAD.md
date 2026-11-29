# Checklist de seguridad (sección 9)

| Requisito | Estado | Dónde / prueba |
|---|---|---|
| Secretos solo en variables de entorno, nunca en el repo ni en el cliente | ✅ | `lib/env.ts` (Zod), `.gitignore` (`.env*`), service role solo en `lib/supabase/admin.ts` (`server-only` + regla ESLint) |
| Secretos obligatorios en producción | ✅ | `AGENT_TOOL_SECRET`, `ELEVENLABS_WEBHOOK_SECRET`, `CRON_SECRET` ≥ 24 caracteres — `lib/env.test.ts` |
| HMAC en webhooks de ElevenLabs | ✅ | `verifyElevenLabsSignature` (tiempo constante, rechaza viejos/futuros) — `lib/security.test.ts`, `tests/db/webhooks.test.ts` |
| `X-Twilio-Signature` en webhooks de Twilio | ✅ | helper oficial `twilio.validateRequest` con URL pública — `tests/db/twilio.test.ts`, `tests/db/messaging.test.ts` |
| Bearer secreto por herramienta | ✅ | `/api/agent/tools/*`, webhook de inicio — `tests/db/tools.test.ts` |
| Rate limit por IP y por `business_id` | ✅ (por instancia) | `lib/security.ts` (120/min IP, 300/min negocio) — DECISIONES 21 |
| RLS estricto: un dueño jamás ve datos de otro negocio | ✅ | migraciones 0002/0004 + FK compuestas — `tests/db/rls.test.ts` |
| Permisos de columnas sensibles (número, agente, plan, tokens de Google) | ✅ | GRANT por columna; `google_connections.refresh_token` sin acceso desde la API |
| Privacidad: el que llama solo ve/cambia sus citas | ✅ | `caller_phone` manda — `tests/db/tools.test.ts` ("Otro número no puede tocar esa cita") |
| Aviso de privacidad visible en la landing | ✅ | `/privacidad` (plantilla; revisar con abogado) |
| Aviso de grabación al inicio (configurable) | ✅ | `recording_notice` → variable dinámica → prompt |
| Retención de audio configurable (30 días por defecto) | ✅ | `audio_retention_days` → `platform_settings.privacy.retention_days`; Toby no almacena audio |
| No almacenar datos de pago | ✅ | el prompt prohíbe pedir tarjetas; no hay campos de pago |
| Auditoría de acciones del agente en `calls` | ✅ | transcripción con `tool_calls`, datos extraídos, evaluación, cita vinculada |
| OAuth de Google con `state` firmado (CSRF) | ✅ | `lib/google-calendar.test.ts` |
| Redirecciones internas seguras (`next`) | ✅ | `safeNext` en login y `/auth/confirm` |

## Pendiente antes de producción
- [ ] Revisar el aviso de privacidad con un abogado y completar los datos del responsable.
- [ ] Rate limit global (Upstash/Postgres) si se despliega en varias instancias con tráfico alto.
- [ ] Conectar Sentry (ver `docs/PRODUCCION.md`).
- [ ] Prueba real con número de staging (`docs/TELEFONO.md`).
