-- ElevenLabs voice agent assignment (TechOps assigns an agent to a client)
alter table if exists public.integrations
  add column if not exists elevenlabs_agent_id text,
  add column if not exists elevenlabs_agent_name text,
  add column if not exists elevenlabs_connected boolean not null default false;
