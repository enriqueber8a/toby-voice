-- =============================================================================
-- Toby · 0004 · Google Calendar (sección 3 y Fase 6)
-- Una conexión OAuth por negocio; cada estilista elige su calendario
-- (staff.google_calendar_id). El refresh token NUNCA es legible desde la API:
-- solo service_role. El dueño ve si está conectado y con qué cuenta.
-- Reversible: ver DOWN.
-- =============================================================================
create table public.google_connections (
  business_id uuid primary key references public.businesses on delete cascade,
  refresh_token text not null,
  google_email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger google_connections_updated_at before update on public.google_connections
  for each row execute function public.set_updated_at();

alter table public.google_connections enable row level security;
grant select (business_id, google_email, created_at) on public.google_connections to authenticated;
grant delete on public.google_connections to authenticated;
create policy google_select_owner on public.google_connections
  for select to authenticated using (public.is_business_owner(business_id));
create policy google_delete_owner on public.google_connections
  for delete to authenticated using (public.is_business_owner(business_id));

alter table public.appointments add column google_event_id text;

-- DOWN
-- alter table public.appointments drop column google_event_id;
-- drop table public.google_connections;
