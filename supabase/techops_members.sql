-- TechOps Members table
-- Run in Supabase SQL editor

create table if not exists public.techops_members (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  full_name text not null,
  role text not null default 'TechOps Engineer',
  status text not null default 'active' check (status in ('active', 'inactive')),
  avatar_url text,
  joined_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_techops_members_email on public.techops_members(email);
create index if not exists idx_techops_members_status on public.techops_members(status);

alter table public.techops_members enable row level security;

drop policy if exists "techops_members_all" on public.techops_members;
create policy "techops_members_all"
  on public.techops_members for all to authenticated
  using (true) with check (true);
