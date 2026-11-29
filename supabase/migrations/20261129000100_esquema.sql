-- =============================================================================
-- Toby · 0001 · Esquema (sección 5)
--
-- Todas las tablas salvo `businesses` llevan business_id. Las relaciones hijas
-- usan llaves foráneas compuestas (id, business_id) para que la base de datos
-- impida mezclar datos de dos negocios (p. ej. una cita con el barbero de otro).
--
-- Cambios respecto al documento (ver docs/DECISIONES.md, Fase 1):
--   * business_hours admite varios tramos por día (comida) y cruza medianoche.
--   * staff_hours / staff_services llevan business_id.
--   * appointments.blocked_until = ends_at + buffer del servicio: la restricción
--     de exclusión usa [starts_at, blocked_until) para respetar el buffer.
--   * Ajustes del negocio: min_notice_min, booking_horizon_days, recording_notice,
--     audio_retention_days, onboarding_step, tone.
--
-- Reversible: ver DOWN al final.
-- =============================================================================

create extension if not exists btree_gist with schema extensions;
create extension if not exists pg_trgm with schema extensions;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Dominio de teléfono E.164 ---------------------------------------------------------
create domain public.e164 as text check (value ~ '^\+[1-9][0-9]{7,14}$');

-- Negocios ---------------------------------------------------------------------------
create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  vertical text not null default 'barberia'
    check (vertical in ('peluqueria', 'barberia', 'spa', 'consultorio', 'otro')),
  timezone text not null default 'America/Tijuana',
  phone_e164 public.e164 unique,              -- número Twilio asignado
  transfer_phone_e164 public.e164,            -- celular del dueño/recepción
  address text,
  maps_url text,
  language text not null default 'es-MX',
  elevenlabs_agent_id text unique,
  voice_id text,
  greeting text check (char_length(greeting) <= 300),
  policies text check (char_length(policies) <= 2000),   -- cancelación, retrasos, anticipos
  tone text not null default 'cálido' check (tone in ('cálido', 'formal', 'casual')),
  plan text not null default 'trial' check (plan in ('trial', 'basico', 'pro')),
  min_notice_min int not null default 30 check (min_notice_min between 0 and 1440),
  booking_horizon_days int not null default 60 check (booking_horizon_days between 1 and 365),
  recording_notice boolean not null default true,
  audio_retention_days int not null default 30 check (audio_retention_days between 0 and 365),
  monthly_minutes_limit int not null default 300 check (monthly_minutes_limit >= 0),
  onboarding_step int not null default 0 check (onboarding_step between 0 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger businesses_updated_at before update on public.businesses
  for each row execute function public.set_updated_at();

-- weekday: 0 = domingo … 6 = sábado (convención de JavaScript Date#getDay)
create table public.business_hours (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses on delete cascade,
  weekday int not null check (weekday between 0 and 6),
  opens time,
  closes time,             -- closes <= opens significa que cierra al día siguiente
  closed boolean not null default false,
  check (closed or (opens is not null and closes is not null and opens <> closes))
);
create index business_hours_business_idx on public.business_hours (business_id, weekday);

create table public.business_closures (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses on delete cascade,
  date date not null,
  reason text check (char_length(reason) <= 120),
  unique (business_id, date)
);

-- Equipo -----------------------------------------------------------------------------
create table public.staff (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  active boolean not null default true,
  google_calendar_id text,
  created_at timestamptz not null default now(),
  unique (id, business_id)
);
create index staff_business_idx on public.staff (business_id);

create table public.staff_hours (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  staff_id uuid not null,
  weekday int not null check (weekday between 0 and 6),
  opens time not null,
  closes time not null check (opens <> closes),
  foreign key (staff_id, business_id) references public.staff (id, business_id) on delete cascade
);
create index staff_hours_staff_idx on public.staff_hours (staff_id, weekday);

-- Servicios --------------------------------------------------------------------------
create table public.services (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  duration_min int not null check (duration_min between 5 and 480),
  price_mxn numeric(10, 2) check (price_mxn >= 0),
  buffer_min int not null default 0 check (buffer_min between 0 and 120),
  active boolean not null default true,
  aliases text[] not null default '{}',   -- "fade", "degradado", "desvanecido"
  description text check (char_length(description) <= 300),
  created_at timestamptz not null default now(),
  unique (id, business_id)
);
create index services_business_idx on public.services (business_id);
create index services_name_trgm_idx on public.services using gin (name extensions.gin_trgm_ops);

create table public.staff_services (
  business_id uuid not null,
  staff_id uuid not null,
  service_id uuid not null,
  primary key (staff_id, service_id),
  foreign key (staff_id, business_id) references public.staff (id, business_id) on delete cascade,
  foreign key (service_id, business_id) references public.services (id, business_id) on delete cascade
);
create index staff_services_service_idx on public.staff_services (service_id);

-- Clientes ---------------------------------------------------------------------------
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses on delete cascade,
  name text check (char_length(name) <= 80),
  phone_e164 public.e164 not null,
  notes text check (char_length(notes) <= 1000),
  last_visit_at timestamptz,
  visits int not null default 0 check (visits >= 0),
  created_at timestamptz not null default now(),
  unique (business_id, phone_e164),
  unique (id, business_id)
);

-- Citas ------------------------------------------------------------------------------
create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses on delete cascade,
  customer_id uuid not null,
  staff_id uuid not null,
  service_id uuid not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  blocked_until timestamptz not null,   -- ends_at + buffer del servicio
  status text not null default 'booked'
    check (status in ('booked', 'confirmed', 'cancelled', 'no_show', 'completed')),
  source text not null default 'ai_call' check (source in ('ai_call', 'panel', 'whatsapp')),
  conversation_id text,
  cancel_reason text check (char_length(cancel_reason) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (blocked_until >= ends_at),
  unique (id, business_id),
  foreign key (customer_id, business_id) references public.customers (id, business_id) on delete cascade,
  foreign key (staff_id, business_id) references public.staff (id, business_id),
  foreign key (service_id, business_id) references public.services (id, business_id),
  -- Nunca dos citas activas traslapadas para el mismo staff (incluye el buffer).
  constraint appointments_no_overlap exclude using gist (
    staff_id with =,
    tstzrange(starts_at, blocked_until, '[)') with &&
  ) where (status in ('booked', 'confirmed'))
);
create index appointments_business_start_idx on public.appointments (business_id, starts_at);
create index appointments_customer_idx on public.appointments (customer_id, starts_at);

create trigger appointments_updated_at before update on public.appointments
  for each row execute function public.set_updated_at();

-- Llamadas ---------------------------------------------------------------------------
create table public.calls (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses on delete cascade,
  conversation_id text unique not null,
  agent_id text,
  caller_e164 text,
  called_e164 text,
  started_at timestamptz,
  duration_s int check (duration_s >= 0),
  outcome text check (outcome in ('booked', 'rescheduled', 'cancelled', 'info', 'message', 'transferred', 'abandoned', 'spam')),
  summary text,
  transcript jsonb,
  audio_url text,
  sentiment text,
  cost_usd numeric(10, 4),
  call_successful text,
  data_collection jsonb,
  evaluation jsonb,
  wants_human boolean,
  complaint boolean,
  appointment_id uuid,
  created_at timestamptz not null default now(),
  unique (id, business_id),
  foreign key (appointment_id, business_id) references public.appointments (id, business_id) on delete set null (appointment_id)
);
create index calls_business_started_idx on public.calls (business_id, started_at desc);

create table public.messages_taken (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses on delete cascade,
  call_id uuid,
  conversation_id text,
  caller_name text check (char_length(caller_name) <= 80),
  caller_e164 text,
  body text not null check (char_length(body) between 1 and 1000),
  handled boolean not null default false,
  handled_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (call_id, business_id) references public.calls (id, business_id) on delete set null (call_id)
);
create index messages_taken_business_idx on public.messages_taken (business_id, handled, created_at desc);

create table public.faq (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses on delete cascade,
  question text not null check (char_length(question) between 1 and 200),
  answer text not null check (char_length(answer) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index faq_business_idx on public.faq (business_id);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses on delete cascade,
  appointment_id uuid,
  channel text not null check (channel in ('whatsapp', 'sms')),
  kind text not null check (kind in ('confirmation', 'reminder_24h', 'reminder_2h', 'owner_message', 'cancellation')),
  to_e164 text,
  provider_sid text,
  status text not null default 'pending' check (status in ('pending', 'sent', 'delivered', 'read', 'failed')),
  error text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (appointment_id, business_id) references public.appointments (id, business_id) on delete cascade
);
-- Idempotencia: un recordatorio de cada tipo por cita.
create unique index notifications_once_idx on public.notifications (appointment_id, kind)
  where appointment_id is not null and kind in ('confirmation', 'reminder_24h', 'reminder_2h');
create index notifications_provider_sid_idx on public.notifications (provider_sid);

create table public.users_businesses (
  user_id uuid not null references auth.users on delete cascade,
  business_id uuid not null references public.businesses on delete cascade,
  role text not null check (role in ('owner', 'staff')),
  created_at timestamptz not null default now(),
  primary key (user_id, business_id)
);
create index users_businesses_business_idx on public.users_businesses (business_id);

-- =============================================================================
-- DOWN
-- drop table if exists public.users_businesses, public.notifications, public.faq,
--   public.messages_taken, public.calls, public.appointments, public.customers,
--   public.staff_services, public.services, public.staff_hours, public.staff,
--   public.business_closures, public.business_hours, public.businesses cascade;
-- drop domain if exists public.e164;
-- drop function if exists public.set_updated_at();
-- =============================================================================
