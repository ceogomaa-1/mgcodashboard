-- Apply after the new client UI uses /api/client/workspace.
-- Only server-managed claims establish staff access, never user_metadata.
create or replace function public.is_techops() returns boolean language sql stable security invoker
set search_path = '' as $$ select lower(coalesce(auth.jwt()->'app_metadata'->>'role','')) = 'techops' $$;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, anon;
-- Security-definer is needed ONLY to read the protected settings row for RLS.
-- The caller cannot choose another identity and ownership is checked here.
create function private.client_feature_access(target_client uuid, feature text)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_techops() or exists (
    select 1 from public.clients c left join public.client_dashboard_settings s on s.client_id = c.id
    where c.id = target_client and lower(c.owner_email) = lower(auth.jwt()->>'email')
      and (case feature
        when 'smart_menu' then lower(trim(c.industry)) = 'restaurant'
        when 'reservations' then lower(trim(c.industry)) = 'restaurant'
        when 'healthcare' then lower(trim(c.industry)) = 'healthcare'
        when 'retail' then lower(trim(c.industry)) = 'retail'
        when 'listings' then lower(trim(c.industry)) = 'real estate'
        when 'contractor_jobs' then lower(trim(c.industry)) = 'trades_contractors'
        when 'contractor_services' then lower(trim(c.industry)) = 'trades_contractors'
        when 'contractor_portfolio' then lower(trim(c.industry)) = 'trades_contractors'
        else feature in ('calendar','voice','reports','support','rue','billing') end)
      and (not coalesce(s.frozen, false) or feature in ('billing','support'))
      and coalesce((s.features->>feature)::boolean, feature <> 'billing')
  );
$$;
revoke all on function private.client_feature_access(uuid, text) from public;
grant execute on function private.client_feature_access(uuid, text) to authenticated, anon;

-- Restrictive policies intersect existing ownership policies, so they cannot
-- accidentally grant access. Server API guards enforce industry eligibility too.
do $$
declare r record;
begin
  for r in select * from (values
    ('restaurant_reservations','client_id','reservations'),
    ('restaurant_menu_clicks','client_id','smart_menu'),
    ('restaurant_site_visits','client_id','smart_menu'),
    ('healthcare_patients','business_id','healthcare'),
    ('retail_customers','business_id','retail'),
    ('retail_transactions','business_id','retail'),
    ('retail_business_settings','business_id','retail'),
    ('contractor_jobs','client_id','contractor_jobs'),
    ('contractor_services','client_id','contractor_services'),
    ('contractor_portfolio','client_id','contractor_portfolio'),
    ('listings','client_id','listings'),
    ('client_reports','client_id','reports'),
    ('client_weekly_analyses','client_id','reports'),
    ('client_feedback','client_id','support'),
    ('jarvis_change_requests','client_id','rue'),
    ('client_website_connections','client_id','rue'),
    ('agents','client_id','voice'),
    ('calls','client_id','voice'),
    ('call_events','client_id','voice')
  ) as x(table_name, owner_column, feature)
  loop
    if to_regclass('public.' || r.table_name) is not null then
      execute format('alter table public.%I enable row level security', r.table_name);
      execute format('create policy dashboard_feature_gate on public.%I as restrictive for all to anon, authenticated using (private.client_feature_access(%I, %L)) with check (private.client_feature_access(%I, %L))', r.table_name, r.owner_column, r.feature, r.owner_column, r.feature);
    end if;
  end loop;
end $$;

-- Profile ownership must be immutable to ordinary clients; otherwise they could
-- assign themselves another account to bypass the new controls.
drop policy if exists "Clients can view their own data" on public.clients;
drop policy if exists "TechOps can insert clients" on public.clients;
drop policy if exists "TechOps can update clients" on public.clients;
drop policy if exists "TechOps can view all clients" on public.clients;
alter table public.clients enable row level security;
create policy dashboard_client_own_profile on public.clients for select to authenticated
  using (lower(owner_email) = lower((select auth.jwt()->>'email')));
create policy dashboard_staff_client_profiles on public.clients for all to authenticated
  using ((select public.is_techops())) with check ((select public.is_techops()));
-- Remove old expressions that queried auth.users in the caller's role.
drop policy if exists "Clients can view their integrations" on public.integrations;
drop policy if exists "TechOps can manage all integrations" on public.integrations;

-- Client code reads a server-projected integration object, never credentials.
alter table public.integrations enable row level security;
create policy dashboard_integration_staff_gate on public.integrations as restrictive
  for all to anon, authenticated using (public.is_techops()) with check (public.is_techops());
create policy dashboard_integration_staff_access on public.integrations
  for all to authenticated using (public.is_techops()) with check (public.is_techops());

-- Storage paths start with client UUID. Existing public image reads are unchanged;
-- uploads/deletions must obey the same freeze and section controls.
create function private.client_upload_access(bucket text, object_name text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare cid uuid;
begin
  if bucket not in ('contractor-photos','listing-uploads') then return true; end if;
  if public.is_techops() then return true; end if;
  begin cid := split_part(object_name, '/', 1)::uuid; exception when invalid_text_representation then return false; end;
  if bucket = 'listing-uploads' then return private.client_feature_access(cid, 'listings'); end if;
  return private.client_feature_access(cid, 'contractor_jobs') or private.client_feature_access(cid, 'contractor_portfolio');
end $$;
revoke all on function private.client_upload_access(text,text) from public;
grant execute on function private.client_upload_access(text,text) to authenticated, anon;
create policy dashboard_upload_insert_gate on storage.objects as restrictive for insert to anon, authenticated
  with check (private.client_upload_access(bucket_id,name));
create policy dashboard_upload_update_gate on storage.objects as restrictive for update to anon, authenticated
  using (private.client_upload_access(bucket_id,name)) with check (private.client_upload_access(bucket_id,name));
create policy dashboard_upload_delete_gate on storage.objects as restrictive for delete to anon, authenticated
  using (private.client_upload_access(bucket_id,name));

create policy dashboard_owned_uploads on storage.objects for all to authenticated
  using (bucket_id in ('contractor-photos','listing-uploads') and private.client_upload_access(bucket_id,name))
  with check (bucket_id in ('contractor-photos','listing-uploads') and private.client_upload_access(bucket_id,name));
