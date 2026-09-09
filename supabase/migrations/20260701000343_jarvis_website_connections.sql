-- Jarvis website automation: per-client GitHub repo + Vercel project mapping
create extension if not exists pgcrypto;

create table if not exists public.client_website_connections (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null unique references public.clients(id) on delete cascade,
  github_repo text not null,
  github_branch text not null default 'main',
  vercel_project_id text not null,
  vercel_team_id text,
  notes text,
  is_enabled boolean not null default true,
  mapped_by_user_id uuid,
  mapped_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists client_website_connections_set_updated_at on public.client_website_connections;
create trigger client_website_connections_set_updated_at
before update on public.client_website_connections
for each row execute function public.set_updated_at();

alter table public.client_website_connections enable row level security;

drop policy if exists techops_full_access_website_connections on public.client_website_connections;
create policy techops_full_access_website_connections on public.client_website_connections
for all using (public.is_techops()) with check (public.is_techops());

drop policy if exists client_read_own_website_connection on public.client_website_connections;
create policy client_read_own_website_connection on public.client_website_connections
for select using (client_id = public.current_client_id());
;
