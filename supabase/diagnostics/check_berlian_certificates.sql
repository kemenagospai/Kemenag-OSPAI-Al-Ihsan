-- PEMERIKSAAN BACA-SAJA: jangan jalankan migration 002 lagi bila sebelumnya sudah SUCCESS.
select to_regclass('public.berlian_certificates') as certificate_table;

select id, name, public, file_size_limit, allowed_mime_types
from storage.buckets
where id = 'berlian-certificates';

select
  n.nspname as schema_name,
  c.relname as table_name,
  c.relrowsecurity as rls_enabled
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where (n.nspname = 'public' and c.relname = 'berlian_certificates')
   or (n.nspname = 'storage' and c.relname = 'objects');

select schemaname, tablename, policyname, roles, cmd
from pg_policies
where (schemaname = 'public' and tablename = 'berlian_certificates')
   or (schemaname = 'storage' and tablename = 'objects')
order by schemaname, tablename, policyname;

select count(*) as certificate_count
from public.berlian_certificates;
