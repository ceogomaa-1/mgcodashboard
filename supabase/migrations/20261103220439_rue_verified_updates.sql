-- Private durable conversations and leased, preview-first website jobs.
create table public.rue_chat_turns (
  id uuid primary key,
  client_id uuid not null references public.clients(id) on delete cascade,
  message text not null check (char_length(message) <= 30000),
  uploads jsonb not null default '[]',
  reply text,
  response jsonb,
  processing_until timestamptz,
  created_at timestamptz not null default now()
);
create index rue_chat_turns_client_time on public.rue_chat_turns(client_id, created_at desc);
alter table public.rue_chat_turns enable row level security;
revoke all on public.rue_chat_turns from anon, authenticated;
grant all on public.rue_chat_turns to service_role;

alter table public.jarvis_change_requests
  add column pipeline_version integer not null default 1,
  add column phase text not null default 'editing',
  add column lease_token uuid,
  add column lease_until timestamptz,
  add column next_attempt_at timestamptz not null default now(),
  add column verification jsonb,
  add column internal_error text;
drop index if exists public.jarvis_one_active_request;

-- Claim only the oldest unfinished job for a client. A lease survives worker death.
create function public.rue_claim_job(job_id uuid, token uuid) returns boolean
language plpgsql security invoker set search_path = public as $$
declare j public.jarvis_change_requests;
begin
  select * into j from public.jarvis_change_requests where id = job_id;
  if j.id is null or j.pipeline_version <> 2 or j.status not in ('queued','working','committed') then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended(j.client_id::text, 0));
  if exists (select 1 from public.jarvis_change_requests x where x.client_id = j.client_id
      and x.id <> j.id and x.pipeline_version = 2 and x.status in ('queued','working','committed')
      and (x.created_at, x.id) < (j.created_at, j.id)) then return false; end if;
  update public.jarvis_change_requests set lease_token = token, lease_until = now() + interval '6 minutes',
    status = 'working', started_at = now()
    where id = job_id and pipeline_version = 2 and status in ('queued','working','committed')
      and (lease_until is null or lease_until < now()) and next_attempt_at <= now();
  return found;
end $$;
revoke all on function public.rue_claim_job(uuid,uuid) from public, anon, authenticated;
grant execute on function public.rue_claim_job(uuid,uuid) to service_role;

-- Evidence stays private; screenshots are never exposed as public storage objects.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('rue-verification','rue-verification',false,20971520,array['application/json','image/png','image/jpeg'])
on conflict (id) do nothing;

-- Client APIs expose a safe projection. Internal diagnostics and screenshots stay server-only.
revoke all on public.jarvis_change_requests from anon, authenticated;
grant all on public.jarvis_change_requests to service_role;

-- Idempotent chat turns, including retries after a dropped connection.
create function public.rue_claim_turn(turn_id uuid, owner_id uuid, body text, files jsonb)
returns boolean language plpgsql security invoker set search_path=public as $$
begin
  insert into rue_chat_turns(id,client_id,message,uploads) values(turn_id,owner_id,body,files) on conflict(id) do nothing;
  update rue_chat_turns set processing_until=now()+interval '4 minutes'
  where id=turn_id and client_id=owner_id and message=body and response is null
    and (processing_until is null or processing_until < now());
  return found;
end $$;
revoke all on function public.rue_claim_turn(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.rue_claim_turn(uuid,uuid,text,jsonb) to service_role;
