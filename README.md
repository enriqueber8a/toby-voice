# Toby

Recepcionista con IA por voz para peluquerías, barberías y negocios con recepción. Contesta 24/7, agenda citas con disponibilidad real, responde dudas, transfiere a una persona y deja todo registrado en un panel.

- Especificación: [`docs/INSTRUCCIONES_CLAUDE_CODE.md`](docs/INSTRUCCIONES_CLAUDE_CODE.md)
- Decisiones: [`docs/DECISIONES.md`](docs/DECISIONES.md) · Cambios: [`CHANGELOG.md`](CHANGELOG.md)

## Arranque local

Requisitos: Node 22+, pnpm, Supabase CLI y Docker.

```bash
pnpm install
cp .env.example .env.local   # llena Supabase con `supabase status`
pnpm db:start && pnpm db:reset
pnpm dev
```
