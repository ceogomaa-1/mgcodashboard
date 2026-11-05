create table public.client_email_login_limits (
  key text primary key,
  window_started_at timestamptz not null default now(),
  last_sent_at timestamptz,
  attempts integer not null default 0
);
alter table public.client_email_login_limits enable row level security;
revoke all on public.client_email_login_limits from anon,authenticated;
grant all on public.client_email_login_limits to service_role;

create function public.claim_client_email_login(email_key text,ip_key text) returns boolean
language plpgsql security invoker set search_path=public as $$
declare subject text; entry public.client_email_login_limits; quota integer;
begin
  delete from client_email_login_limits where window_started_at<now()-interval '2 days';
  foreach subject in array array[ip_key,email_key] loop
    insert into client_email_login_limits(key) values(subject) on conflict(key) do nothing;
    select * into entry from client_email_login_limits where key=subject for update;
    quota:=case when subject=email_key then 6 else 30 end;
    if entry.window_started_at<now()-interval '1 hour' then
      update client_email_login_limits set attempts=0,window_started_at=now() where key=subject;
      entry.attempts:=0;
    end if;
    if entry.attempts>=quota or (subject=email_key and entry.last_sent_at>now()-interval '60 seconds') then return false; end if;
    update client_email_login_limits set attempts=attempts+1,last_sent_at=now() where key=subject;
  end loop;
  return true;
end $$;
revoke all on function public.claim_client_email_login(text,text) from public,anon,authenticated;
grant execute on function public.claim_client_email_login(text,text) to service_role;
