create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
alter table public.jarvis_change_requests add column if not exists retry_of uuid unique references public.jarvis_change_requests(id) on delete set null;
create index if not exists rue_pending_recovery on public.jarvis_change_requests(next_attempt_at,created_at)
  where pipeline_version=2 and status in ('queued','working','committed');

create or replace function public.rue_due_jobs() returns table(id uuid,client_id uuid)
language sql security invoker set search_path=public as $$
  select q.id,q.client_id from (
    select distinct on (j.client_id) j.id,j.client_id,j.next_attempt_at,j.lease_until,j.created_at
    from jarvis_change_requests j where j.pipeline_version=2 and j.status in ('queued','working','committed')
    order by j.client_id,j.created_at,j.id
  ) q where q.next_attempt_at<=now() and (q.lease_until is null or q.lease_until<now())
  order by q.created_at limit 20;
$$;
revoke all on function public.rue_due_jobs() from public,anon,authenticated;
grant execute on function public.rue_due_jobs() to service_role;

-- Provision rue_worker_secret through Vault, never in source control. Enable after deploying the endpoint.
select cron.schedule('rue-worker-recovery','* * * * *',$job$
  select net.http_post(
    url := 'https://www.mgcodashboard.com/api/internal/jarvis/recover',
    headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer ' ||
      (select decrypted_secret from vault.decrypted_secrets where name='rue_worker_secret')),
    body := '{}'::jsonb, timeout_milliseconds := 15000
  ) where exists(select 1 from vault.secrets where name='rue_worker_secret');
$job$);
select cron.alter_job((select jobid from cron.job where jobname='rue-worker-recovery'),active:=false);
