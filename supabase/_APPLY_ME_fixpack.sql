-- ============================================================================
-- MG&CO Dashboard — FIX PACK combined migration (idempotent, safe to re-run)
-- Apply: Supabase -> SQL editor -> paste this file -> Run.
-- Covers: (1) site visit tracking, (2) ElevenLabs assignment, (3) client feedback
-- RLS policies only created if helper functions is_techops()/current_client_id()
-- exist; tables are created regardless (server routes use the service role).
-- ============================================================================

-- ========== 1. site visit tracking ==========
alter table if exists public.integrations
  add column if not exists site_visit_token text;

update public.integrations
  set site_visit_token = encode(gen_random_bytes(16), 'hex')
  where site_visit_token is null;

create table if not exists public.restaurant_site_visits (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  visited_at timestamptz not null default now(),
  path text, referrer text, user_agent text,
  device text, country text, session_id text, visitor_hash text
);
create index if not exists rsv_client_time_idx on public.restaurant_site_visits(client_id, visited_at desc);

-- ========== 2. elevenlabs ==========
alter table if exists public.integrations
  add column if not exists elevenlabs_agent_id text,
  add column if not exists elevenlabs_agent_name text,
  add column if not exists elevenlabs_connected boolean not null default false;

-- ========== 3. client feedback ==========
create table if not exists public.client_feedback (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  business_name text, industry text, owner_email text,
  message text not null,
  attachments jsonb not null default '[]'::jsonb,
  status text not null default 'pending' check (status in ('pending','reviewing','resolved')),
  techops_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists client_feedback_created_at_idx on public.client_feedback(created_at desc);

-- ========== RLS: only enable + add policies IF the helper functions exist ==========
do $$
declare has_helpers boolean;
begin
  select
    exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
           where n.nspname='public' and p.proname='is_techops')
    and
    exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
           where n.nspname='public' and p.proname='current_client_id')
  into has_helpers;

  if has_helpers then
    execute 'alter table public.restaurant_site_visits enable row level security';
    execute 'drop policy if exists "techops_all_site_visits" on public.restaurant_site_visits';
    execute 'create policy "techops_all_site_visits" on public.restaurant_site_visits for all to authenticated using (is_techops()) with check (is_techops())';
    execute 'drop policy if exists "client_own_site_visits" on public.restaurant_site_visits';
    execute 'create policy "client_own_site_visits" on public.restaurant_site_visits for select to authenticated using (client_id = current_client_id())';

    execute 'alter table public.client_feedback enable row level security';
    execute 'drop policy if exists "techops_all_feedback" on public.client_feedback';
    execute 'create policy "techops_all_feedback" on public.client_feedback for all to authenticated using (is_techops()) with check (is_techops())';
    execute 'drop policy if exists "client_insert_feedback" on public.client_feedback';
    execute 'create policy "client_insert_feedback" on public.client_feedback for insert to authenticated with check (client_id = current_client_id())';
    execute 'drop policy if exists "client_read_own_feedback" on public.client_feedback';
    execute 'create policy "client_read_own_feedback" on public.client_feedback for select to authenticated using (client_id = current_client_id())';
  else
    raise notice 'RLS helper functions missing — tables created WITHOUT policies. Server routes use service role.';
  end if;
end $$;
