create table if not exists public.client_feedback (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  business_name text,
  industry text,
  owner_email text,
  message text not null,
  attachments jsonb not null default '[]'::jsonb,  -- [{ name, path, size, mime }]
  status text not null default 'pending' check (status in ('pending','reviewing','resolved')),
  techops_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists client_feedback_client_id_idx on public.client_feedback(client_id);
create index if not exists client_feedback_status_idx on public.client_feedback(status);
create index if not exists client_feedback_created_at_idx on public.client_feedback(created_at desc);

alter table public.client_feedback enable row level security;

-- TechOps: full access
drop policy if exists "techops_all_feedback" on public.client_feedback;
create policy "techops_all_feedback"
  on public.client_feedback for all to authenticated
  using (is_techops()) with check (is_techops());

-- Clients: insert + read their own
drop policy if exists "client_insert_feedback" on public.client_feedback;
create policy "client_insert_feedback"
  on public.client_feedback for insert to authenticated
  with check (client_id = current_client_id());

drop policy if exists "client_read_own_feedback" on public.client_feedback;
create policy "client_read_own_feedback"
  on public.client_feedback for select to authenticated
  using (client_id = current_client_id());
