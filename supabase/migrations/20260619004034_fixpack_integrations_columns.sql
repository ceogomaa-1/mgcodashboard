-- Feature 1 + 3: additive columns on integrations (safe, no RLS change here)
alter table if exists public.integrations
  add column if not exists site_visit_token text,
  add column if not exists elevenlabs_agent_id text,
  add column if not exists elevenlabs_agent_name text,
  add column if not exists elevenlabs_connected boolean not null default false;

-- Backfill a public beacon token for every existing client
update public.integrations
  set site_visit_token = encode(gen_random_bytes(16), 'hex')
  where site_visit_token is null;;
