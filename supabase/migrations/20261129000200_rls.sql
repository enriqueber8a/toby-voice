-- =============================================================================
-- Toby · 0002 · Permisos y RLS (sección 9: "un dueño jamás ve datos de otro negocio")
--
-- Dos capas:
--   1. GRANTs: qué operaciones/columnas existen para `authenticated` (anon: nada).
--   2. RLS: sobre qué filas. Todo se filtra por membresía en users_businesses.
--
-- Los webhooks, las server tools del agente y el cron usan service_role
-- (lib/supabase/admin.ts), que ignora RLS: ese código filtra por business_id
-- resuelto en el servidor (por número llamado / agent_id), nunca por input.
--
-- Reversible: ver DOWN al final.
-- =============================================================================

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated, public;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated, public;

-- Helpers ---------------------------------------------------------------------------
create or replace function public.is_business_member(b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.users_businesses ub
    where ub.business_id = b and ub.user_id = auth.uid()
  )
$$;

create or replace function public.is_business_owner(b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.users_businesses ub
    where ub.business_id = b and ub.user_id = auth.uid() and ub.role = 'owner'
  )
$$;

grant execute on function public.is_business_member(uuid) to authenticated;
grant execute on function public.is_business_owner(uuid) to authenticated;

-- Alta de negocio desde el onboarding: crea el negocio y la membresía de dueño.
create or replace function public.create_business(
  p_name text,
  p_vertical text default 'barberia',
  p_timezone text default 'America/Tijuana'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'Inicia sesión para continuar.' using errcode = 'TB001';
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_timezone) then
    raise exception 'Zona horaria inválida: %', p_timezone using errcode = 'TB002';
  end if;

  insert into public.businesses (name, vertical, timezone, onboarding_step)
  values (p_name, p_vertical, p_timezone, 1)
  returning id into v_id;

  insert into public.users_businesses (user_id, business_id, role)
  values (v_uid, v_id, 'owner');

  -- Horario por defecto: lunes a sábado 10:00–20:00, domingo cerrado.
  insert into public.business_hours (business_id, weekday, opens, closes, closed)
  select v_id, d, case when d = 0 then null else '10:00'::time end,
         case when d = 0 then null else '20:00'::time end, d = 0
  from generate_series(0, 6) as d;

  return v_id;
end;
$$;

-- Supabase concede EXECUTE a anon por privilegios por defecto de otro rol:
-- se revoca explícitamente en cada función.
revoke all on function public.create_business(text, text, text) from public, anon;
revoke all on function public.is_business_member(uuid) from public, anon;
revoke all on function public.is_business_owner(uuid) from public, anon;
revoke all on function public.set_updated_at() from public, anon, authenticated;
grant execute on function public.create_business(text, text, text) to authenticated;

-- Activar RLS en todas las tablas -----------------------------------------------------
alter table public.businesses enable row level security;
alter table public.business_hours enable row level security;
alter table public.business_closures enable row level security;
alter table public.staff enable row level security;
alter table public.staff_hours enable row level security;
alter table public.services enable row level security;
alter table public.staff_services enable row level security;
alter table public.customers enable row level security;
alter table public.appointments enable row level security;
alter table public.calls enable row level security;
alter table public.messages_taken enable row level security;
alter table public.faq enable row level security;
alter table public.notifications enable row level security;
alter table public.users_businesses enable row level security;

-- businesses: los miembros leen; el dueño edita la configuración.
-- phone_e164, elevenlabs_agent_id, plan y monthly_minutes_limit los asigna el servidor.
grant select on public.businesses to authenticated;
grant update (name, vertical, timezone, transfer_phone_e164, address, maps_url, language, voice_id,
              greeting, policies, tone, min_notice_min, booking_horizon_days, recording_notice,
              audio_retention_days, onboarding_step)
  on public.businesses to authenticated;

create policy businesses_select on public.businesses
  for select to authenticated using (public.is_business_member(id));
create policy businesses_update_owner on public.businesses
  for update to authenticated
  using (public.is_business_owner(id)) with check (public.is_business_owner(id));

-- Configuración (horarios, cierres, equipo, servicios, FAQ): miembros leen, dueño escribe.
do $$
declare
  t text;
begin
  foreach t in array array['business_hours', 'business_closures', 'staff', 'staff_hours',
                           'services', 'staff_services', 'faq']
  loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (public.is_business_member(business_id))',
      t || '_select', t);
    execute format(
      'create policy %I on public.%I for all to authenticated
         using (public.is_business_owner(business_id))
         with check (public.is_business_owner(business_id))',
      t || '_write_owner', t);
  end loop;
end;
$$;

-- customers: miembros leen y editan (el staff anota); solo el dueño borra.
grant select, insert, delete on public.customers to authenticated;
grant update (name, phone_e164, notes) on public.customers to authenticated;
create policy customers_select on public.customers
  for select to authenticated using (public.is_business_member(business_id));
create policy customers_insert on public.customers
  for insert to authenticated with check (public.is_business_member(business_id));
create policy customers_update on public.customers
  for update to authenticated
  using (public.is_business_member(business_id)) with check (public.is_business_member(business_id));
create policy customers_delete_owner on public.customers
  for delete to authenticated using (public.is_business_owner(business_id));

-- appointments: miembros leen, crean y cambian estado desde el panel.
-- La restricción de exclusión impide traslapes aunque se inserte desde aquí.
grant select, insert on public.appointments to authenticated;
grant update (staff_id, service_id, starts_at, ends_at, blocked_until, status, cancel_reason)
  on public.appointments to authenticated;
create policy appointments_select on public.appointments
  for select to authenticated using (public.is_business_member(business_id));
create policy appointments_insert on public.appointments
  for insert to authenticated with check (public.is_business_member(business_id));
create policy appointments_update on public.appointments
  for update to authenticated
  using (public.is_business_member(business_id)) with check (public.is_business_member(business_id));

-- calls / notifications: solo lectura (los escribe el servidor).
grant select on public.calls, public.notifications to authenticated;
create policy calls_select on public.calls
  for select to authenticated using (public.is_business_member(business_id));
create policy notifications_select on public.notifications
  for select to authenticated using (public.is_business_member(business_id));

-- messages_taken: miembros leen y marcan como atendidos.
grant select on public.messages_taken to authenticated;
grant update (handled, handled_at) on public.messages_taken to authenticated;
create policy messages_select on public.messages_taken
  for select to authenticated using (public.is_business_member(business_id));
create policy messages_update on public.messages_taken
  for update to authenticated
  using (public.is_business_member(business_id)) with check (public.is_business_member(business_id));

-- users_businesses: cada quien ve su membresía; el dueño ve y gestiona al staff.
-- Las membresías de dueño solo las crea create_business() o el servidor.
grant select, insert, delete on public.users_businesses to authenticated;
create policy ub_select on public.users_businesses
  for select to authenticated
  using (user_id = auth.uid() or public.is_business_owner(business_id));
create policy ub_insert_staff on public.users_businesses
  for insert to authenticated
  with check (role = 'staff' and public.is_business_owner(business_id));
create policy ub_delete_staff on public.users_businesses
  for delete to authenticated
  using (role = 'staff' and public.is_business_owner(business_id));

-- =============================================================================
-- DOWN
-- drop function if exists public.create_business(text, text, text),
--   public.is_business_owner(uuid), public.is_business_member(uuid);
-- Por tabla: drop policy ...; alter table ... disable row level security;
-- grant all on all tables in schema public to anon, authenticated;  -- defaults de Supabase
-- =============================================================================
