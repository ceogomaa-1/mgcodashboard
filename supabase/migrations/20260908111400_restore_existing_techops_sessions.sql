-- Existing staff sessions may predate the app_metadata role claim. Treat an
-- active server-managed TechOps directory entry as authoritative too.
create or replace function public.is_techops()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    lower(coalesce(auth.jwt()->'app_metadata'->>'role', '')) = 'techops'
    or exists (
      select 1
      from public.techops_members tm
      where lower(tm.email) = lower(coalesce(auth.jwt()->>'email', ''))
        and lower(coalesce(tm.status, '')) = 'active'
    );
$$;

revoke all on function public.is_techops() from public, anon;
grant execute on function public.is_techops() to authenticated, service_role;
