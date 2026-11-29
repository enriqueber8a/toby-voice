# Teléfono (Fase 4)

Cómo conectar un número real a Toby y probar los 8 escenarios por teléfono.

> **Costo:** comprar un número de Twilio y las llamadas tienen costo. Toby nunca compra números automáticamente; el dueño de la plataforma lo hace en la consola de Twilio.

## 1. Número de Twilio
1. En Twilio Console → Phone Numbers → Buy a number. Para Tijuana conviene un número de EE. UU. (619/858) o de México (+52 664) si está disponible y cumple los requisitos regulatorios de Twilio para México.
2. No configures webhooks de voz en Twilio: ElevenLabs los configura al importarlo.

## 2. Importarlo en ElevenLabs y asignarlo al agente
- Desde el onboarding (paso 5) o con código: `assignPhoneNumber(db, createElevenLabsPort(), businessId, "+1619…")` (usa `TWILIO_ACCOUNT_SID` / `TWILIO_AUTH_TOKEN`).
- Equivalente en el dashboard: ElevenLabs → Phone Numbers → Import → Twilio (Label, número, SID, token) y asignar el agente.
- Guarda el número en `businesses.phone_e164`: el webhook de inicio lo usa para saber qué negocio recibió la llamada.

## 3. Transferencia a una persona
- `businesses.transfer_phone_e164` (celular del dueño o recepción). Si existe, el agente se provisiona con `transfer_to_number` hacia `{{transfer_phone}}` (tipo conferencia).
- Si nadie contesta, el prompt indica tomar un recado (`take_message`) → aviso por WhatsApp al dueño (Fase 6).

## 4. Desvío del número actual del negocio
`lib/forwarding.ts` genera los códigos (también se muestran en el onboarding):

| Cuándo | Activar | Quitar |
|---|---|---|
| No contesta | `**61*<número de Toby>#` | `##61#` |
| Ocupado | `**67*<número de Toby>#` | `##67#` |
| Apagado / sin señal | `**62*<número de Toby>#` | `##62#` |
| Siempre | `**21*<número de Toby>#` | `##21#` |
| Quitar todos | `##002#` | |

Líneas fijas (Telmex, Izzi, Totalplay): pedir el desvío a la compañía.

## 5. Prueba real antes de cada release
Desde un celular, al número de staging, recorrer los escenarios de `agents/tests/escenarios.json`:

- [ ] Cliente nuevo agenda corte para mañana en la tarde → cita en el panel + WhatsApp.
- [ ] Cliente recurrente (número del seed) reprograma su cita.
- [ ] Horario ocupado → ofrece alternativas.
- [ ] Precio de un servicio que no existe → no inventa.
- [ ] "Quiero hablar con alguien" → transfiere.
- [ ] Habla en inglés → responde en inglés.
- [ ] Llamada de spam → termina amablemente.
- [ ] Cambia de opinión a mitad del flujo → no reserva lo anterior.
- [ ] La llamada aparece en Llamadas con resumen, transcripción y resultado.
