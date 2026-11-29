# Decisiones técnicas

Desviaciones o huecos de `INSTRUCCIONES_CLAUDE_CODE.md`. Regla: la opción más simple y segura.

## General

1. **El producto se llama Toby, no Lía.** Indicado por el dueño. El agente se presenta como Toby; el documento de instrucciones se conserva tal cual.
2. **pnpm** en lugar de npm (`pnpm dev`, `pnpm test`). Más rápido y con lockfile estricto.
3. **Next.js 16** (la versión estable actual). `middleware.ts` se llama `proxy.ts`.
4. **Cache Components desactivado.** Casi todo el panel depende de la sesión; activarlo obliga a envolver cada lectura de cookies en `<Suspense>` sin beneficio claro.
5. **Variables de integraciones opcionales al arrancar.** Solo Supabase es obligatorio. ElevenLabs, Twilio y Google se exigen al usarse (`requireServerEnv`) para poder desarrollar sin cuentas pagadas. En producción son obligatorios `AGENT_TOOL_SECRET`, `ELEVENLABS_WEBHOOK_SECRET` y `CRON_SECRET` (≥ 24 caracteres).
6. **Variables extra de Twilio**: `TWILIO_SMS_FROM`, `TWILIO_MESSAGING_SERVICE_SID` y los Content SID de cada plantilla (`TWILIO_TEMPLATE_*`). La doc de Twilio exige Messaging Service y `ContentSid` para enviar plantillas de WhatsApp (https://www.twilio.com/docs/whatsapp/tutorial/send-whatsapp-notification-messages-templates).
7. **Rosa `signal` como fondo lleva texto oscuro (`ink`).** Blanco sobre `#E5487A` no llega a AA (≈3.6:1). Para texto rosa sobre papel se usa `--signal-ink` `#B5245A`.
