-- Enable RLS ONLY on tables that are accessed exclusively via the service-role
-- key (which bypasses RLS) or not queried by the app at all. Verified against the
-- codebase: zero browser reads, zero user-scoped server reads. App behavior
-- unchanged; anon/public access closed.
--
-- Tables with 0 policies become service-role-only (fully closed to anon).
-- public.users keeps its existing self-access policies (auth.uid() = id), which
-- already deny anon (auth.uid() is null for anon).

alter table public.users                  enable row level security;
alter table public.appointments           enable row level security;
alter table public.call_logs              enable row level security;
alter table public.support_tickets        enable row level security;
alter table public.client_reports         enable row level security;
alter table public.client_weekly_analyses enable row level security;
alter table public.healthcare_patients    enable row level security;
alter table public.retail_business_settings enable row level security;;
