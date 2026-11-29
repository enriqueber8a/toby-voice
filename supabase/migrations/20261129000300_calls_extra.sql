-- =============================================================================
-- Toby · 0003 · Datos extra de llamadas (webhook post-llamada de ElevenLabs)
-- metadata.cost viene en créditos de ElevenLabs, no en USD: se guarda aparte.
-- Reversible: ver DOWN.
-- =============================================================================
alter table public.calls
  add column cost_credits int check (cost_credits >= 0),
  add column termination_reason text,
  add column language text,
  add column event_timestamp bigint,
  add column customer_id uuid,
  add constraint calls_customer_fk foreign key (customer_id, business_id)
    references public.customers (id, business_id) on delete set null (customer_id);

create index calls_customer_idx on public.calls (customer_id);

-- DOWN
-- alter table public.calls drop constraint calls_customer_fk, drop column customer_id,
--   drop column event_timestamp, drop column language, drop column termination_reason, drop column cost_credits;
