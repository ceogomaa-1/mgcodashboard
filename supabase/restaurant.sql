-- Restaurant module schema

-- Add restaurant_menu_url to integrations table
alter table if exists public.integrations
  add column if not exists restaurant_menu_url text;

-- Reservations table
create table if not exists public.restaurant_reservations (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  customer_name text not null,
  party_size int not null check (party_size >= 1 and party_size <= 50),
  reservation_date date not null,
  reservation_time time not null,
  phone text,
  special_requests text,
  status text not null default 'confirmed' check (status in ('confirmed', 'cancelled', 'no_show')),
  created_at timestamptz not null default now()
);

create index if not exists restaurant_reservations_client_id_idx on public.restaurant_reservations(client_id);
create index if not exists restaurant_reservations_date_idx on public.restaurant_reservations(reservation_date);

-- Menu click analytics table
create table if not exists public.restaurant_menu_clicks (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  clicked_at timestamptz not null default now()
);

create index if not exists restaurant_menu_clicks_client_id_idx on public.restaurant_menu_clicks(client_id);
create index if not exists restaurant_menu_clicks_clicked_at_idx on public.restaurant_menu_clicks(clicked_at desc);

-- RLS for restaurant_reservations
alter table public.restaurant_reservations enable row level security;

-- TechOps: full access
create policy if not exists "techops_all_reservations"
  on public.restaurant_reservations
  for all
  to authenticated
  using (is_techops())
  with check (is_techops());

-- Clients: access own reservations
create policy if not exists "client_own_reservations"
  on public.restaurant_reservations
  for all
  to authenticated
  using (client_id = current_client_id())
  with check (client_id = current_client_id());

-- RLS for restaurant_menu_clicks
alter table public.restaurant_menu_clicks enable row level security;

create policy if not exists "techops_all_menu_clicks"
  on public.restaurant_menu_clicks
  for all
  to authenticated
  using (is_techops())
  with check (is_techops());

create policy if not exists "client_own_menu_clicks"
  on public.restaurant_menu_clicks
  for all
  to authenticated
  using (client_id = current_client_id())
  with check (client_id = current_client_id());
