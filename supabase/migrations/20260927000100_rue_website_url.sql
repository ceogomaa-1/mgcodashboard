alter table public.client_website_connections add column if not exists website_url text;
-- Refuse ambiguous assignments instead of allowing one client to edit another's site.
create unique index if not exists client_website_unique_repo
  on public.client_website_connections (lower(github_repo));
create unique index if not exists client_website_unique_project
  on public.client_website_connections (vercel_project_id);
create unique index if not exists jarvis_one_active_request
  on public.jarvis_change_requests (client_id) where status in ('queued', 'working');
alter table public.jarvis_change_requests add column if not exists website_connection jsonb;
