-- Server-only editing checkpoints and private visual-editor drafts.
-- No client storage policy is added: access is through tenant-checked server routes.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('rue-worker-state', 'rue-worker-state', false, 52428800, array['application/json'])
on conflict (id) do update set public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
