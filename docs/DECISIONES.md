# Decisiones técnicas

Desviaciones o huecos de `INSTRUCCIONES_CLAUDE_CODE.md`. Regla: la opción más simple y segura.

## General

1. **El producto se llama Toby, no Lía.** Indicado por el dueño. El agente se presenta como Toby; el documento de instrucciones se conserva tal cual.
2. **pnpm** en lugar de npm (`pnpm dev`, `pnpm test`). Más rápido y con lockfile estricto.
3. **Next.js 16** (la versión estable actual). `middleware.ts` se llama `proxy.ts`.
4. **Cache Components desactivado.** Casi todo el panel depende de la sesión; activarlo obliga a envolver cada lectura de cookies en `<Suspense>` sin beneficio claro.
5. **Variables de integraciones opcionales al arrancar.** Solo Supabase es obligatorio. ElevenLabs, Twilio y Google se exigen al usarse (`requireServerEnv`) para poder desarrollar sin cuentas pagadas. En producción son obligatorios `AGENT_TOOL_SECRET`, `ELEVENLABS_WEBHOOK_SECRET` y `CRON_SECRET` (≥ 24 caracteres).
6. **Variables extra de Twilio**: `TWILIO_SMS_FROM`, `TWILIO_MESSAGING_SERVICE_SID` y los Content SID de cada plantilla (`TWILIO_TEMPLATE_*`). La doc de Twilio exige Messaging Service y `ContentSid` para enviar plantillas de WhatsApp (https://www.twilio.com/docs/whatsapp/tutorial/send-whatsapp-notification-messages-templates).
7. **Contraste AA (verificado con axe en todas las pantallas).** Ni blanco ni `ink` sobre `#E5487A` llegan a 4.5:1: los botones con texto usan el rosa profundo `--signal-ink` `#B5245A` con texto blanco (≈6.5:1); el rosa `#E5487A` queda para la onda de voz y acentos. El aqua de texto `#1A7F84` da 4.3:1 sobre papel: se oscureció a `#177379` (≈5:1).

## Fase 1

8. **`blocked_until` en `appointments`** (= fin + buffer del servicio). La restricción de exclusión usa `[starts_at, blocked_until)`; así el buffer también se respeta a nivel BD. Una expresión `ends_at + interval` no se puede indexar (no es inmutable).
9. **Varios tramos por día y horarios que cruzan medianoche** en `business_hours` (cierre <= apertura = día siguiente). Permite cerrar para comer.
10. **Staff sin horario propio usa el del negocio.** Simplifica el onboarding; el horario del staff solo restringe.
11. **Columnas extra en `businesses`**: `min_notice_min` (30), `booking_horizon_days` (60), `recording_notice`, `audio_retention_days` (30), `monthly_minutes_limit`, `onboarding_step`, `tone`.
12. **Resolución difusa en TypeScript, no en pg_trgm.** Cada negocio tiene pocas decenas de servicios; hacerlo en memoria evita un viaje a la BD (latencia de voz) y se prueba sin base de datos. Se dejó el índice trigram en `services.name` por si se necesita búsqueda en SQL.
13. **Los horarios ofrecidos se separan ≥ 30 min** y uno por hora de inicio: evita ofrecer "4:00, 4:15, 4:30".
14. **Los endpoints sin usuario usan service role** y filtran siempre por `business_id` resuelto en el servidor (por número llamado o `agent_id`), nunca por un `business_id` enviado en el body.
15. **Permisos de funciones revocados explícitamente a `anon`.** Supabase los concede por privilegios por defecto de otro rol; las pruebas lo detectaron.
16. **`phone_e164`, `elevenlabs_agent_id`, `plan` y `monthly_minutes_limit` no los puede escribir el dueño**: los asigna la provisión (servidor).

## Fase 2

17. **`business_id` llega en el body como variable dinámica** (`{{business_id}}`, la pone nuestro webhook de inicio, no el LLM). Se valida que exista y, si llega `agent_id` (`{{system__agent_id}}`), que coincida con el agente del negocio. Junto con el Bearer secreto, un tercero no puede consultar otro negocio.
18. **El teléfono de quien llama manda.** `find_booking`, `reschedule_booking` y `cancel_booking` usan `caller_phone` (`{{system__caller_id}}`); el `customer_phone` del LLM solo se usa si no hay número de origen (pruebas desde el widget web). Evita que alguien consulte o cancele citas ajenas diciendo otro número.
19. **`get_business_info` acepta `topic` con o sin acento** y cualquier valor desconocido cae en `otro` (FAQ). Agrega `question` opcional.
20. **Horarios devueltos en ISO con desfase local** (`2026-12-01T16:30:00-08:00`): el LLM los devuelve tal cual a `create_booking`, sin ambigüedad de zona.
21. **Rate limit en memoria por instancia.** Suficiente para frenar abuso; si se necesita global, mover a Upstash/Postgres.

## Fase 3

22. **Firma HMAC implementada siguiendo el SDK oficial**, no de memoria: `@elevenlabs/elevenlabs-js` → `wrapper/webhooks.js` (`t=<unix>,v0=hex(HMAC_SHA256(secret, "t.rawBody"))`, tolerancia 30 min). La docs solo dice "usa el SDK". Se reimplementó para comparar en tiempo constante y rechazar timestamps del futuro; una prueba confirma que el SDK acepta nuestras firmas.
23. **Tools y secreto compartidos por toda la plataforma**, un agente por negocio. El negocio llega como variable dinámica; así un cambio en una tool no requiere tocar cada agente.
24. **El webhook de inicio se autentica con el mismo `AGENT_TOOL_SECRET`** (header configurado en ElevenLabs). La docs no define firma para este webhook.
25. **Número desconocido en el webhook de inicio → 200 con variables vacías**, no error: un fallo del webhook puede impedir que la llamada conecte.
26. **`metadata.cost` se guarda como `cost_credits`** (créditos de ElevenLabs), no como USD.
27. **El audio no se almacena en Toby**: la retención se configura en ElevenLabs (`privacy.retention_days` = `audio_retention_days` del negocio). Los eventos `post_call_audio` se ignoran.
28. **Valores a confirmar en la cuenta** (no se pudieron probar sin API key): LLM `gemini-3.5-flash` (está en el enum del SDK), TTS `eleven_flash_v2_5` (el de menor latencia del enum), voz por defecto `cjVigY5qzO86Huf0OWal` (default de la API), transferencia `phone_dynamic_variable` con `transfer_phone`, preset de idioma `en`.
29. **Comprar números de Twilio no se automatiza** (cuesta dinero). `assignPhoneNumber` importa en ElevenLabs un número ya comprado.

## Fase 4

30. **Criterio de aceptación pendiente de cuenta real.** "Los 8 escenarios funcionan por teléfono" requiere un número de Twilio (costo) y API key de ElevenLabs. Todo el código está listo y probado con dobles; falta la prueba manual de `docs/TELEFONO.md`.
31. **Firma de Twilio contra `APP_BASE_URL`**: detrás de Vercel o un túnel, `request.url` no es la URL que Twilio firmó.

## Fase 5

32. **Formularios con `useActionState` + Zod en el servidor**, sin React Hook Form: son formularios simples y así funcionan sin JavaScript; la validación real siempre es la del servidor.
33. **Voces**: sin API key no se puede listar la Voice Library; se muestra un campo de Voice ID. Con API key se listan las voces en español de la cuenta con su muestra.
34. **"Probar a Toby" requiere agente público** (la docs del widget dice que hoy necesita autenticación desactivada). Para un agente privado habría que generar `signed-url` en el servidor.
35. **El staff del negocio puede ver el panel pero no editar Agente ni Negocio** (solo dueño); sí puede manejar la agenda y los recados.
36. **`node_modules` vive en `node_modules.nosync` con un enlace simbólico** en esta máquina: la carpeta Documents se sincroniza con iCloud y sacaba archivos del disco, colgando ESLint/TypeScript. No afecta a CI ni a Vercel.

## Fase 6

37. **Google Calendar con REST + `fetch`, sin `googleapis`.** El paquete pesa decenas de MB y solo se usan 4 endpoints (token, events, freeBusy, calendarList).
38. **Una conexión de Google por negocio** (la del dueño) y cada estilista elige un calendario de esa cuenta (los compartidos con el dueño aparecen). Es lo más simple para una barbería; conexiones por estilista quedan para después.
39. **La agenda interna manda.** Google solo agrega horarios ocupados; si tarda más de 700 ms o falla, se ignora para no frenar la llamada.
40. **Respaldo a SMS** si WhatsApp falla o no está configurado; si no hay Twilio, la notificación queda `failed` con el motivo (visible para depurar).
41. **CONFIRMAR/CANCELAR actúan sobre la cita más próxima a la que se le mandó mensaje a ese número**, porque el remitente de WhatsApp es compartido entre negocios.
42. **Cron cada 15 min** requiere plan Pro de Vercel (Hobby solo permite uno diario). Alternativa: `pg_cron` de Supabase llamando a la ruta.
43. **Criterio "confirmación < 30 s tras colgar"**: la confirmación sale al crear la cita (durante la llamada), no al colgar. Falta medirlo con Twilio real.

## Fase 7

44. **Al pasar el límite, Toby no cuelga**: sigue contestando, responde dudas, toma recados y transfiere; solo deja de agendar. Perder llamadas sería peor para el negocio que un excedente de minutos.
45. **Sentry y Stripe no se instalaron**: requieren cuentas (y Stripe implica costos/decisiones de precio). Quedó el punto de integración (`onRequestError`) y el modelo de planes; ver `docs/PRODUCCION.md`.
46. **Uso en créditos de ElevenLabs**, no en pesos: el precio por crédito depende del plan contratado.
