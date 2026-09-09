-- Feature 1: real Smart Menu visit tracking
create table if not exists public.restaurant_site_visits (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  visited_at timestamptz not null default now(),
  path text,
  referrer text,
  user_agent text,
  device text,
  country text,
  session_id text,
  visitor_hash text
);
create index if not exists rsv_client_id_idx on public.restaurant_site_visits(client_id);
create index if not exists rsv_visited_at_idx on public.restaurant_site_visits(visited_at desc);
create index if not exists rsv_client_time_idx on public.restaurant_site_visits(client_id, visited_at desc);

alter table public.restaurant_site_visits enable row level security;

drop policy if exists "techops_all_site_visits" on public.restaurant_site_visits;
create policy "techops_all_site_visits"
  on public.restaurant_site_visits for all to authenticated
  using (is_techops()) with check (is_techops());

drop policy if exists "client_own_site_visits" on public.restaurant_site_visits;
create policy "client_own_site_visits"
  on public.restaurant_site_visits for select to authenticated
  using (client_id = current_client_id());

-- Feature 4: client feedback inbox
create table if not exists public.client_feedback (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  business_name text,
  industry text,
  owner_email text,
  message text not null,
  attachments jsonb not null default '[]'::jsonb,
  status text not null default 'pending' check (status in ('pending','reviewing','resolved')),
  techops_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists client_feedback_client_id_idx on public.client_feedback(client_id);
create index if not exists client_feedback_status_idx on public.client_feedback(status);
create index if not exists client_feedback_created_at_idx on public.client_feedback(created_at desc);

alter table public.client_feedback enable row level security;

drop policy if exists "techops_all_feedback" on public.client_feedback;
create policy "techops_all_feedback"
  on public.client_feedback for all to authenticated
  using (is_techops()) with check (is_techops());

drop policy if exists "client_insert_feedback" on public.client_feedback;
create policy "client_insert_feedback"
  on public.client_feedback for insert to authenticated
  with check (client_id = current_client_id());

drop policy if exists "client_read_own_feedback" on public.client_feedback;
create policy "client_read_own_feedback"
  on public.client_feedback for select to authenticated
  using (client_id = current_client_id());;
