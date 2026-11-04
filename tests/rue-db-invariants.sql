-- Executes inside a rolled-back transaction. No test requests reach the worker.
begin;
do $$
declare client uuid; first_job uuid:=gen_random_uuid(); second_job uuid:=gen_random_uuid(); turn uuid:=gen_random_uuid();
begin
  select id into client from public.clients where not exists(select 1 from public.jarvis_change_requests j where j.client_id=clients.id and j.pipeline_version=2 and j.status in ('queued','working','committed')) limit 1;
  if client is null then raise exception 'Need an idle client for transaction-only checks'; end if;
  insert into public.jarvis_change_requests(id,client_id,user_message,pipeline_version,created_at) values(first_job,client,'Transaction-only lease check',2,now()-interval '1 second'),(second_job,client,'Transaction-only queue check',2,now());
  if not public.rue_claim_job(first_job,gen_random_uuid()) then raise exception 'First job not claimed'; end if;
  if public.rue_claim_job(first_job,gen_random_uuid()) then raise exception 'Duplicate worker claimed a live lease'; end if;
  if public.rue_claim_job(second_job,gen_random_uuid()) then raise exception 'Queue order violated'; end if;
  update public.jarvis_change_requests set status='deployed' where id=first_job;
  if not public.rue_claim_job(second_job,gen_random_uuid()) then raise exception 'Next queued job blocked'; end if;
  if not public.rue_claim_turn(turn,client,'Memory test','[]') then raise exception 'Turn not saved'; end if;
  if public.rue_claim_turn(turn,client,'Memory test','[]') then raise exception 'Duplicate turn accepted'; end if;
  if public.rue_claim_turn(turn,client,'Changed message','[]') then raise exception 'Idempotency mismatch accepted'; end if;
  if has_table_privilege('authenticated','public.rue_chat_turns','select') or has_table_privilege('authenticated','public.jarvis_change_requests','select') then raise exception 'Private diagnostics exposed'; end if;
  if has_function_privilege('anon','public.rue_claim_job(uuid,uuid)','execute') then raise exception 'Anonymous worker access'; end if;
end $$;
rollback;
