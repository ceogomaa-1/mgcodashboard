-- Jarvis website automation: queued change requests + processing status
create extension if not exists pgcrypto;

create table if not exists public.jarvis_change_requests (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  user_message text not null,
  attachments jsonb not null default '[]'::jsonb,
  status text not null default 'queued'
    check (status in ('queued', 'working', 'committed', 'deployed', 'failed')),
  commit_sha text,
  commit_url text,
  files_changed jsonb not null default '[]'::jsonb,
  deployment_id text,
  deployment_url text,
  summary text,
  error_message text,
  agent_steps int not null default 0,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  completed_at timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists jarvis_change_requests_client_created_idx
  on public.jarvis_change_requests (client_id, created_at desc);

create index if not exists jarvis_change_requests_status_idx
  on public.jarvis_change_requests (status);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists jarvis_change_requests_set_updated_at on public.jarvis_change_requests;
create trigger jarvis_change_requests_set_updated_at
before update on public.jarvis_change_requests
for each row execute function public.set_updated_at();

alter table public.jarvis_change_requests enable row level security;

drop policy if exists techops_full_access_jarvis_change_requests on public.jarvis_change_requests;
create policy techops_full_access_jarvis_change_requests on public.jarvis_change_requests
for all using (public.is_techops()) with check (public.is_techops());

drop policy if exists client_read_own_jarvis_change_requests on public.jarvis_change_requests;
create policy client_read_own_jarvis_change_requests on public.jarvis_change_requests
for select using (client_id = public.current_client_id());
;
