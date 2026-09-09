-- The TechOps directory is an authorization source, so only existing active
-- TechOps users and the service role may read or change it.
drop policy if exists "techops_members_all" on public.techops_members;
drop policy if exists "techops_members_staff_only" on public.techops_members;

create policy "techops_members_staff_only"
  on public.techops_members
  for all
  to authenticated
  using ((select public.is_techops()))
  with check ((select public.is_techops()));
