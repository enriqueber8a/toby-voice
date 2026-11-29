# Toby

Recepcionista con IA por voz para peluquerías, barberías y negocios con recepción. Contesta 24/7, agenda con disponibilidad real, responde dudas, transfiere a una persona, confirma por WhatsApp y deja todo en un panel.

- Especificación: [`docs/INSTRUCCIONES_CLAUDE_CODE.md`](docs/INSTRUCCIONES_CLAUDE_CODE.md) (el documento dice "Lía"; el producto es Toby)
- Decisiones: [`docs/DECISIONES.md`](docs/DECISIONES.md) · Cambios: [`CHANGELOG.md`](CHANGELOG.md)
- Agente ElevenLabs: [`agents/README.md`](agents/README.md) · Teléfono: [`docs/TELEFONO.md`](docs/TELEFONO.md)
- Producción: [`docs/PRODUCCION.md`](docs/PRODUCCION.md) · Seguridad: [`docs/SEGURIDAD.md`](docs/SEGURIDAD.md)

## Arranque local

Requisitos: Node 22+, pnpm, Supabase CLI y Docker.

```bash
pnpm install
pnpm db:start && pnpm db:reset      # Supabase local con el seed "Barbería Don Chuy"
cp .env.example .env.local           # llena Supabase con `supabase status`
pnpm dev
```

Usuarios demo (solo local, contraseña `toby-demo-2026`): `dueno@donchuy.test`, `staff@donchuy.test`, `dueno@esteticaluz.test`.

## Pruebas

| Comando | Qué cubre |
|---|---|
| `pnpm test` | unitarias: motor de disponibilidad (43 casos), resolución de servicios, voz, teléfonos, firmas, definiciones del agente |
| `pnpm test:db` | contra Supabase local: RLS entre negocios, exclusión de traslapes, reservas concurrentes, tools, webhooks, mensajería, límites |
| `pnpm test:e2e` | Playwright: onboarding completo y panel (escritorio y móvil) |
| `pnpm tools:try` | llama a las server tools en local o por un túnel |

## Arquitectura en una línea
Llamada → Twilio → agente de ElevenLabs → (`/api/webhooks/elevenlabs/init` da el contexto) → server tools `/api/agent/tools/*` sobre Supabase → al colgar, `/api/webhooks/elevenlabs/post-call` guarda la llamada → WhatsApp con Twilio → panel en Next.js.
