-- Pemeriksaan baca-saja untuk modul Notulensi Rapat V1.5.
select
  to_regclass('public.meeting_minutes') as meeting_minutes_table,
  (select relrowsecurity from pg_class where oid = to_regclass('public.meeting_minutes')) as rls_enabled,
  (select public from storage.buckets where id = 'meeting-minutes') as bucket_is_public,
  (select file_size_limit from storage.buckets where id = 'meeting-minutes') as bucket_file_size_limit,
  (select count(*) from pg_policies where schemaname = 'public' and tablename = 'meeting_minutes') as table_policy_count,
  (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname ilike '%notulensi%') as storage_policy_count;
