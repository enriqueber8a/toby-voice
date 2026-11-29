# Agente de ElevenLabs

Toby es un agente de ElevenLabs por negocio, con 7 webhook tools **compartidas** por toda la plataforma (el negocio llega como variable dinámica `business_id`).

| Archivo | Qué es |
|---|---|
| `prompts/system_prompt.es.md` | Prompt de sistema (sección 6.3) con variables `{{…}}` |
| `templates/peluqueria.json`, `templates/generico.json` | LLM, voz, límites, datos a recolectar y criterios de evaluación por giro |
| `tests/escenarios.json` | Los 8 escenarios de conversación de la sección 10 |
| `agent_configs/`, `tool_configs/` | Generados con `pnpm elevenlabs:build` (formato del CLI, para revisar diffs o `elevenlabs agents push`) |

La configuración se construye en código (`lib/elevenlabs/agent-config.ts`, `lib/elevenlabs/tool-definitions.ts`) con los tipos del SDK oficial.

## Puesta en marcha (una vez)

1. **URL pública.** ElevenLabs debe alcanzar tu backend: despliega en Vercel o usa un túnel (`cloudflared tunnel --url http://localhost:3000`). Pon esa URL en `APP_BASE_URL`.
2. **Secretos.** Genera valores largos y aleatorios para `AGENT_TOOL_SECRET` y `CRON_SECRET` (por ejemplo, con `openssl rand -hex 32`).
3. **Tools compartidas:** `pnpm elevenlabs:setup`. Crea el secreto `Bearer …` y las 7 tools; copia `ELEVENLABS_TOOL_SECRET_ID` y `ELEVENLABS_TOOL_IDS` al entorno.
4. **Webhooks de la cuenta** (ElevenLabs → Agents → Settings):
   - *Conversation initiation webhook*: `APP_BASE_URL/api/webhooks/elevenlabs/init`, header `Authorization` = el secreto `Bearer <AGENT_TOOL_SECRET>`.
   - *Post-call webhook*: `APP_BASE_URL/api/webhooks/elevenlabs/post-call`, tipo transcripción, autenticación HMAC. Copia el secreto a `ELEVENLABS_WEBHOOK_SECRET`.
5. **Agente del negocio:** `pnpm elevenlabs:provision <business_id>` (el onboarding lo hace solo). En la pestaña *Security* del agente, confirma que "Fetch initiation client data from a webhook" esté activo.
6. **Probar en el navegador** antes del teléfono: panel → Agente → "Probar a Toby".

## Revisar en el dashboard

Algunos valores se eligieron sin poder probarlos contra la cuenta (ver `docs/DECISIONES.md`): el LLM (`gemini-3.5-flash`), el modelo de voz (`eleven_flash_v2_5`), la voz por defecto y la transferencia con `phone_dynamic_variable`. Ajusta en la plantilla y vuelve a provisionar.
