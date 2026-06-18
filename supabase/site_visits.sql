-- Real Smart Menu website visit tracking (replaces self-click counting)

-- Per-client public token used by the beacon to identify which site is reporting.
-- Public-safe (it only allows writing a visit row, nothing else).
alter table if exists public.integrations
  add column if not exists site_visit_token text;

-- Backfill a token for existing rows + default for new ones
update public.integrations
  set site_visit_token = encode(gen_random_bytes(16), 'hex')
  where site_visit_token is null;

create table if not exists public.restaurant_site_visits (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  visited_at timestamptz not null default now(),
  path text,
  referrer text,
  user_agent text,
  device text,                 -- 'mobile' | 'desktop' | 'tablet' | null
  country text,                -- from request geo header if available
  session_id text,             -- random id from the beacon, for unique-visitor estimation
  visitor_hash text            -- hashed ip+ua (day-salted) for dedupe; never store raw IP
);

create index if not exists rsv_client_id_idx on public.restaurant_site_visits(client_id);
create index if not exists rsv_visited_at_idx on public.restaurant_site_visits(visited_at desc);
create index if not exists rsv_client_time_idx on public.restaurant_site_visits(client_id, visited_at desc);

alter table public.restaurant_site_visits enable row level security;

-- TechOps full access
drop policy if exists "techops_all_site_visits" on public.restaurant_site_visits;
create policy "techops_all_site_visits"
  on public.restaurant_site_visits for all to authenticated
  using (is_techops()) with check (is_techops());

-- Clients read their own visits
drop policy if exists "client_own_site_visits" on public.restaurant_site_visits;
create policy "client_own_site_visits"
  on public.restaurant_site_visits for select to authenticated
  using (client_id = current_client_id());

-- NOTE: inserts come from the public beacon endpoint via the SERVICE ROLE key
-- (supabaseAdmin), which bypasses RLS, so no insert policy for anon is needed.
