-- =============================================================================
-- Toby · seed de desarrollo (SOLO local; `pnpm db:reset` lo aplica)
--
-- Contraseña de todos los usuarios demo: toby-demo-2026
--   dueno@donchuy.test      dueño · Barbería Don Chuy
--   staff@donchuy.test      staff · Barbería Don Chuy
--   dueno@esteticaluz.test  dueño · Estética Luz (segundo negocio, para pruebas de aislamiento)
--
-- UUID fijos para que las pruebas (tests/db) los referencien.
-- =============================================================================

-- Usuarios ------------------------------------------------------------------------
with demo (id, email) as (
  values
    ('00000000-0000-4000-a000-000000000001'::uuid, 'dueno@donchuy.test'),
    ('00000000-0000-4000-a000-000000000002'::uuid, 'staff@donchuy.test'),
    ('00000000-0000-4000-a000-000000000003'::uuid, 'dueno@esteticaluz.test')
),
inserted as (
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  )
  select '00000000-0000-0000-0000-000000000000', d.id, 'authenticated', 'authenticated', d.email,
         extensions.crypt('toby-demo-2026', extensions.gen_salt('bf')), now(),
         '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
  from demo d
  returning id, email
)
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), i.id, i.id::text,
       jsonb_build_object('sub', i.id::text, 'email', i.email, 'email_verified', true),
       'email', now(), now(), now()
from inserted i;

-- Negocios ------------------------------------------------------------------------
insert into public.businesses (id, name, vertical, timezone, phone_e164, transfer_phone_e164, address, maps_url,
                               elevenlabs_agent_id, greeting, policies, plan, onboarding_step)
values
  ('10000000-0000-4000-a000-000000000001', 'Barbería Don Chuy', 'barberia', 'America/Tijuana',
   '+526640000001', '+526649990001',
   'Av. Revolución 1234, Zona Centro, Tijuana, B.C.', 'https://maps.google.com/?q=Barberia+Don+Chuy+Tijuana',
   'agent_demo_donchuy',
   '¡Hola! Gracias por llamar a Barbería Don Chuy, te atiende Toby. ¿En qué te puedo ayudar?',
   'Si no puedes venir, avísanos con 2 horas de anticipación. Con más de 15 minutos de retraso, podríamos reagendar tu cita. No pedimos anticipo.',
   'pro', 5),
  ('10000000-0000-4000-a000-000000000002', 'Estética Luz', 'peluqueria', 'America/Mexico_City',
   '+525500000002', '+525599990002', 'Calle Durango 45, Roma Norte, CDMX', null,
   'agent_demo_luz', null, null, 'trial', 5);

insert into public.users_businesses (user_id, business_id, role) values
  ('00000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000001', 'owner'),
  ('00000000-0000-4000-a000-000000000002', '10000000-0000-4000-a000-000000000001', 'staff'),
  ('00000000-0000-4000-a000-000000000003', '10000000-0000-4000-a000-000000000002', 'owner');

-- Horarios: Don Chuy lun–vie 10–20, sáb 9–18, dom cerrado. Luz mar–sáb 10–19.
insert into public.business_hours (business_id, weekday, opens, closes, closed)
select '10000000-0000-4000-a000-000000000001'::uuid, d,
       case when d = 0 then null when d = 6 then '09:00'::time else '10:00'::time end,
       case when d = 0 then null when d = 6 then '18:00'::time else '20:00'::time end,
       d = 0
from generate_series(0, 6) d
union all
select '10000000-0000-4000-a000-000000000002'::uuid, d,
       case when d in (0, 1) then null else '10:00'::time end,
       case when d in (0, 1) then null else '19:00'::time end,
       d in (0, 1)
from generate_series(0, 6) d;

insert into public.business_closures (business_id, date, reason) values
  ('10000000-0000-4000-a000-000000000001', '2026-12-25', 'Navidad'),
  ('10000000-0000-4000-a000-000000000001', '2027-01-01', 'Año Nuevo');

-- Equipo ----------------------------------------------------------------------------
insert into public.staff (id, business_id, name) values
  ('20000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000001', 'Chuy'),
  ('20000000-0000-4000-a000-000000000002', '10000000-0000-4000-a000-000000000001', 'Beto'),
  ('20000000-0000-4000-a000-000000000003', '10000000-0000-4000-a000-000000000001', 'Memo'),
  ('20000000-0000-4000-a000-000000000011', '10000000-0000-4000-a000-000000000002', 'Luz');

-- Chuy: sin horario propio (usa el del negocio). Beto: lun–vie 12–20. Memo: mié–sáb 10–18.
insert into public.staff_hours (business_id, staff_id, weekday, opens, closes)
select '10000000-0000-4000-a000-000000000001'::uuid, '20000000-0000-4000-a000-000000000002'::uuid, d, '12:00'::time, '20:00'::time
from generate_series(1, 5) d
union all
select '10000000-0000-4000-a000-000000000001'::uuid, '20000000-0000-4000-a000-000000000003'::uuid, d, '10:00'::time, '18:00'::time
from generate_series(3, 6) d;

-- Servicios ---------------------------------------------------------------------------
insert into public.services (id, business_id, name, duration_min, price_mxn, buffer_min, aliases, description) values
  ('30000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000001', 'Corte de caballero', 30, 200, 5,
   '{corte,"corte de pelo","corte clásico","corte caballero"}', 'Corte clásico con tijera y máquina.'),
  ('30000000-0000-4000-a000-000000000002', '10000000-0000-4000-a000-000000000001', 'Fade / degradado', 45, 250, 5,
   '{fade,degradado,desvanecido,taper}', 'Degradado a navaja con acabado.'),
  ('30000000-0000-4000-a000-000000000003', '10000000-0000-4000-a000-000000000001', 'Arreglo de barba', 30, 150, 5,
   '{barba,perfilado,rasurado,"afeitado"}', 'Perfilado con toalla caliente.'),
  ('30000000-0000-4000-a000-000000000004', '10000000-0000-4000-a000-000000000001', 'Corte + barba', 60, 320, 10,
   '{"corte y barba",combo,paquete}', 'Corte de caballero más arreglo de barba.'),
  ('30000000-0000-4000-a000-000000000005', '10000000-0000-4000-a000-000000000001', 'Corte infantil', 30, 160, 5,
   '{niño,"corte de niño",infantil,niña}', 'Para menores de 12 años.'),
  ('30000000-0000-4000-a000-000000000006', '10000000-0000-4000-a000-000000000001', 'Tinte', 90, 450, 10,
   '{color,canas,"pintar el pelo",teñir}', 'Tinte completo; cubre canas.'),
  ('30000000-0000-4000-a000-000000000011', '10000000-0000-4000-a000-000000000002', 'Corte de dama', 60, 380, 10,
   '{corte,"corte de pelo"}', null);

-- Chuy hace todo; Beto todo menos tinte; Memo todo menos infantil.
insert into public.staff_services (business_id, staff_id, service_id)
select '10000000-0000-4000-a000-000000000001'::uuid, st.id, sv.id
from public.staff st cross join public.services sv
where st.business_id = '10000000-0000-4000-a000-000000000001'
  and sv.business_id = '10000000-0000-4000-a000-000000000001'
  and not (st.name = 'Beto' and sv.name = 'Tinte')
  and not (st.name = 'Memo' and sv.name = 'Corte infantil')
union all
select '10000000-0000-4000-a000-000000000002'::uuid, '20000000-0000-4000-a000-000000000011'::uuid, '30000000-0000-4000-a000-000000000011'::uuid;

-- FAQ ------------------------------------------------------------------------------
insert into public.faq (business_id, question, answer) values
  ('10000000-0000-4000-a000-000000000001', '¿Aceptan tarjeta?', 'Sí, aceptamos tarjeta de débito y crédito, y también efectivo.'),
  ('10000000-0000-4000-a000-000000000001', '¿Hay estacionamiento?', 'Hay estacionamiento público a media cuadra, sobre la calle Tercera.'),
  ('10000000-0000-4000-a000-000000000001', '¿Atienden sin cita?', 'Sí, si hay lugar. Con cita te garantizamos tu horario.');

-- Clientes y citas ----------------------------------------------------------------------
insert into public.customers (id, business_id, name, phone_e164, visits, last_visit_at, notes) values
  ('40000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000001', 'Ricardo Pérez', '+526641110001', 8, now() - interval '20 days', 'Le gusta el fade bajo.'),
  ('40000000-0000-4000-a000-000000000002', '10000000-0000-4000-a000-000000000001', 'Jorge Salinas', '+526641110002', 3, now() - interval '45 days', null),
  ('40000000-0000-4000-a000-000000000003', '10000000-0000-4000-a000-000000000001', 'Daniel Ortiz', '+526641110003', 1, now() - interval '90 days', null),
  ('40000000-0000-4000-a000-000000000011', '10000000-0000-4000-a000-000000000002', 'Mariana López', '+525511110011', 2, now() - interval '10 days', null);

-- Citas de mañana (hora local del negocio) para tener algo ocupado.
with base as (
  select ((now() at time zone 'America/Tijuana')::date + 1) as d
)
insert into public.appointments (id, business_id, customer_id, staff_id, service_id, starts_at, ends_at, blocked_until, status, source)
select v.id::uuid, '10000000-0000-4000-a000-000000000001'::uuid, v.customer::uuid, v.staff::uuid, v.service::uuid,
       (b.d + v.t::time) at time zone 'America/Tijuana',
       (b.d + v.t::time) at time zone 'America/Tijuana' + make_interval(mins => v.dur),
       (b.d + v.t::time) at time zone 'America/Tijuana' + make_interval(mins => v.dur + v.buf),
       'booked', v.source
from base b,
  (values
    ('50000000-0000-4000-a000-000000000001', '40000000-0000-4000-a000-000000000001', '20000000-0000-4000-a000-000000000001', '30000000-0000-4000-a000-000000000002', '11:00', 45, 5, 'ai_call'),
    ('50000000-0000-4000-a000-000000000002', '40000000-0000-4000-a000-000000000002', '20000000-0000-4000-a000-000000000001', '30000000-0000-4000-a000-000000000001', '16:00', 30, 5, 'panel')
  ) as v(id, customer, staff, service, t, dur, buf, source);

-- Llamadas de ejemplo ------------------------------------------------------------------
insert into public.calls (business_id, conversation_id, agent_id, caller_e164, called_e164, started_at, duration_s,
                          outcome, summary, transcript, cost_usd, call_successful, appointment_id, customer_id)
values
  ('10000000-0000-4000-a000-000000000001', 'conv_demo_001', 'agent_demo_donchuy', '+526641110001', '+526640000001',
   now() - interval '3 hours', 94, 'booked',
   'Ricardo agendó un fade con Chuy para mañana a las 11:00.',
   '[{"role":"agent","message":"¡Hola Ricardo! Gracias por llamar a Barbería Don Chuy, te atiende Toby.","time_in_call_secs":0},
     {"role":"user","message":"Quiero un fade para mañana en la mañana.","time_in_call_secs":4},
     {"role":"agent","message":"Tengo a las once con Chuy. ¿Te queda bien?","time_in_call_secs":9},
     {"role":"user","message":"Sí, perfecto.","time_in_call_secs":13}]'::jsonb,
   0.12, 'success', '50000000-0000-4000-a000-000000000001', '40000000-0000-4000-a000-000000000001'),
  ('10000000-0000-4000-a000-000000000001', 'conv_demo_002', 'agent_demo_donchuy', '+526641119999', '+526640000001',
   now() - interval '1 hour', 41, 'info', 'Preguntó el precio del corte infantil.', '[]'::jsonb, 0.05, 'success', null, null),
  ('10000000-0000-4000-a000-000000000001', 'conv_demo_003', 'agent_demo_donchuy', '+526641118888', '+526640000001',
   now() - interval '30 minutes', 63, 'message', 'Dejó recado: quiere cotizar servicio a domicilio para una boda.', '[]'::jsonb, 0.07, 'success', null, null);

insert into public.messages_taken (business_id, conversation_id, caller_name, caller_e164, body)
values ('10000000-0000-4000-a000-000000000001', 'conv_demo_003', 'Alejandro', '+526641118888',
        'Quiere cotizar servicio a domicilio para 6 personas en una boda el 12 de diciembre.');
