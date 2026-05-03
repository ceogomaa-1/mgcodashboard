-- Trades/Contractors module schema

-- ─── contractor_services ────────────────────────────────────────────────────
create table if not exists public.contractor_services (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references public.clients(id) on delete cascade,
  name        text not null,
  description text,
  price       numeric(10,2) not null default 0,
  price_type  text not null default 'flat' check (price_type in ('flat', 'starting_from')),
  created_at  timestamptz not null default now()
);

create index if not exists contractor_services_client_id_idx on public.contractor_services(client_id);

alter table public.contractor_services enable row level security;

drop policy if exists "techops_all_contractor_services" on public.contractor_services;
create policy "techops_all_contractor_services"
  on public.contractor_services for all to authenticated
  using (is_techops()) with check (is_techops());

drop policy if exists "client_own_contractor_services" on public.contractor_services;
create policy "client_own_contractor_services"
  on public.contractor_services for all to authenticated
  using (client_id = current_client_id()) with check (client_id = current_client_id());

-- ─── contractor_jobs ────────────────────────────────────────────────────────
create table if not exists public.contractor_jobs (
  id              uuid primary key default gen_random_uuid(),
  client_id       uuid not null references public.clients(id) on delete cascade,
  customer_name   text not null,
  customer_email  text,
  customer_phone  text,
  services_json   jsonb not null default '[]',
  quote_total     numeric(10,2) not null default 0,
  notes           text,
  status          text not null default 'lead'
                    check (status in ('lead', 'quoted', 'in_progress', 'job_done')),
  before_photos   text[] not null default '{}',
  after_photos    text[] not null default '{}',
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists contractor_jobs_client_id_idx on public.contractor_jobs(client_id);
create index if not exists contractor_jobs_status_idx    on public.contractor_jobs(status);

alter table public.contractor_jobs enable row level security;

drop policy if exists "techops_all_contractor_jobs" on public.contractor_jobs;
create policy "techops_all_contractor_jobs"
  on public.contractor_jobs for all to authenticated
  using (is_techops()) with check (is_techops());

drop policy if exists "client_own_contractor_jobs" on public.contractor_jobs;
create policy "client_own_contractor_jobs"
  on public.contractor_jobs for all to authenticated
  using (client_id = current_client_id()) with check (client_id = current_client_id());

-- ─── contractor_portfolio ───────────────────────────────────────────────────
create table if not exists public.contractor_portfolio (
  id               uuid primary key default gen_random_uuid(),
  client_id        uuid not null references public.clients(id) on delete cascade,
  job_id           uuid references public.contractor_jobs(id) on delete set null,
  service_tags     text[] not null default '{}',
  location         text,
  before_photos    text[] not null default '{}',
  after_photos     text[] not null default '{}',
  completion_date  date,
  published        boolean not null default false,
  created_at       timestamptz not null default now()
);

create index if not exists contractor_portfolio_client_id_idx on public.contractor_portfolio(client_id);

alter table public.contractor_portfolio enable row level security;

drop policy if exists "techops_all_contractor_portfolio" on public.contractor_portfolio;
create policy "techops_all_contractor_portfolio"
  on public.contractor_portfolio for all to authenticated
  using (is_techops()) with check (is_techops());

drop policy if exists "client_own_contractor_portfolio" on public.contractor_portfolio;
create policy "client_own_contractor_portfolio"
  on public.contractor_portfolio for all to authenticated
  using (client_id = current_client_id()) with check (client_id = current_client_id());
