-- Sales Rep module schema
-- Run this in your Supabase SQL editor

-- Sales reps table
create table if not exists public.sales_reps (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  full_name text,
  commission_rate numeric(5,2) not null default 10.00, -- percentage (e.g. 10 = 10%)
  monthly_goal numeric(10,2) default 5000.00,          -- monthly revenue goal in $
  status text not null default 'active' check (status in ('active', 'inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Onboarding submissions table (client intake forms)
create table if not exists public.onboarding_submissions (
  id uuid primary key default gen_random_uuid(),
  sales_rep_id uuid references public.sales_reps(id) on delete set null,
  sales_rep_email text,
  sales_rep_name text,

  -- Business Information
  business_name text not null,
  owner_name text not null,
  owner_email text not null,
  phone text not null,
  industry text not null,
  website text,
  address text,
  city text,
  state text,
  zip_code text,

  -- Current Operations
  business_hours text,
  monthly_call_volume text,
  current_setup text,
  pain_points text,

  -- Services & Contract
  services_interested text[],
  monthly_budget text,
  contract_length text,
  referral_source text,
  notes text,

  -- Status (managed by TechOps)
  status text not null default 'pending' check (status in ('pending', 'reviewing', 'approved', 'rejected', 'converted')),
  techops_notes text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Sales commissions table
create table if not exists public.sales_commissions (
  id uuid primary key default gen_random_uuid(),
  sales_rep_id uuid references public.sales_reps(id) on delete set null,
  sales_rep_email text,
  submission_id uuid references public.onboarding_submissions(id) on delete set null,
  client_name text not null,
  deal_value numeric(10,2) not null default 0,     -- monthly contract value
  commission_rate numeric(5,2) not null default 10.00,
  commission_amount numeric(10,2) not null default 0,
  status text not null default 'pending' check (status in ('pending', 'approved', 'paid')),
  paid_at timestamptz,
  notes text,
  created_at timestamptz not null default now()
);

-- Indexes
create index if not exists idx_onboarding_submissions_sales_rep_id on public.onboarding_submissions(sales_rep_id);
create index if not exists idx_onboarding_submissions_sales_rep_email on public.onboarding_submissions(sales_rep_email);
create index if not exists idx_onboarding_submissions_status on public.onboarding_submissions(status);
create index if not exists idx_onboarding_submissions_created_at on public.onboarding_submissions(created_at desc);
create index if not exists idx_sales_commissions_sales_rep_id on public.sales_commissions(sales_rep_id);
create index if not exists idx_sales_commissions_sales_rep_email on public.sales_commissions(sales_rep_email);

-- RLS
alter table public.sales_reps enable row level security;
alter table public.onboarding_submissions enable row level security;
alter table public.sales_commissions enable row level security;

-- Permissive policies (service role bypasses these; adjust for stricter auth later)
drop policy if exists "sales_reps_authenticated_all" on public.sales_reps;
create policy "sales_reps_authenticated_all"
  on public.sales_reps for all to authenticated
  using (true) with check (true);

drop policy if exists "onboarding_submissions_authenticated_all" on public.onboarding_submissions;
create policy "onboarding_submissions_authenticated_all"
  on public.onboarding_submissions for all to authenticated
  using (true) with check (true);

drop policy if exists "sales_commissions_authenticated_all" on public.sales_commissions;
create policy "sales_commissions_authenticated_all"
  on public.sales_commissions for all to authenticated
  using (true) with check (true);
