-- Per-client dashboard controls. Apply only to the dashboard project.
-- No subscriptions are created, changed, charged, or canceled by this migration.
create table public.client_dashboard_settings (
  client_id uuid primary key references public.clients(id) on delete cascade,
  features jsonb not null default '{}'::jsonb check (jsonb_typeof(features) = 'object'),
  frozen boolean not null default false,
  billing jsonb not null default '{}'::jsonb check (jsonb_typeof(billing) = 'object'),
  revision integer not null default 0 check (revision >= 0),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
alter table public.client_dashboard_settings enable row level security;
revoke all on public.client_dashboard_settings from anon, authenticated;
grant all on public.client_dashboard_settings to service_role;
-- Customer IDs may never be shared by two client accounts.
create unique index client_billing_square_customer_unique
  on public.client_dashboard_settings ((billing->>'square_customer_id'))
  where coalesce(billing->>'square_customer_id', '') <> '';
create table public.client_dashboard_audit (
  id bigint generated always as identity primary key,
  client_id uuid not null references public.clients(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  previous_settings jsonb not null,
  new_settings jsonb not null
);
create index client_dashboard_audit_client_idx on public.client_dashboard_audit(client_id, created_at desc);
alter table public.client_dashboard_audit enable row level security;
revoke all on public.client_dashboard_audit from anon, authenticated;
grant all on public.client_dashboard_audit to service_role;
grant usage, select on sequence public.client_dashboard_audit_id_seq to service_role;

-- Compare-and-swap plus audit in one transaction. Only the authenticated server
-- TechOps endpoint has the service credential required to call this function.
create function public.save_client_dashboard_settings(p_client_id uuid, p_actor_id uuid,
  p_revision integer, p_features jsonb, p_frozen boolean, p_billing jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare old_row public.client_dashboard_settings; new_row public.client_dashboard_settings;
begin
  insert into public.client_dashboard_settings(client_id) values(p_client_id) on conflict do nothing;
  select * into old_row from public.client_dashboard_settings where client_id = p_client_id for update;
  if old_row.revision <> p_revision then raise exception 'Settings changed. Reload before saving.' using errcode = '40001'; end if;
  update public.client_dashboard_settings set features = p_features, frozen = p_frozen,
    billing = p_billing, revision = revision + 1, updated_at = now(), updated_by = p_actor_id
    where client_id = p_client_id returning * into new_row;
  insert into public.client_dashboard_audit(client_id, actor_id, previous_settings, new_settings)
    values(p_client_id, p_actor_id, to_jsonb(old_row), to_jsonb(new_row));
  return to_jsonb(new_row);
end $$;
revoke all on function public.save_client_dashboard_settings(uuid, uuid, integer, jsonb, boolean, jsonb) from public, anon, authenticated;
grant execute on function public.save_client_dashboard_settings(uuid, uuid, integer, jsonb, boolean, jsonb) to service_role;


-- Registered by the deployment runner in the same transaction.
