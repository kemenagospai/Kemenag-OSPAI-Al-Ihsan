-- KEMENAG OSPAI V1.3 - MIGRASI E-SERTIFIKAT BERLIAN
-- Jalankan SETELAH supabase/migrations/001_kemenag_ospai_v12.sql berhasil.
-- File PDF disimpan dalam bucket privat; penerima tidak diberi akses SELECT langsung.
-- Pencarian publik harus melalui Edge Function lookup-berlian-certificate.

-- 0. Pemeriksaan prasyarat agar pesan kegagalan jelas dan tidak membuat perubahan parsial.
do $$
begin
  if to_regclass('public.profiles') is null
     or to_regclass('public.events') is null
     or to_regclass('public.tarawih_schedules') is null then
    raise exception 'Tabel dasar V1.2 belum lengkap. Jalankan 001_kemenag_ospai_v12.sql terlebih dahulu.';
  end if;

  if to_regprocedure('private.has_any_role(text[])') is null then
    raise exception 'Fungsi private.has_any_role(text[]) tidak ditemukan. Pastikan migrasi V1.2 berhasil dijalankan.';
  end if;

  if to_regclass('storage.objects') is null or to_regclass('storage.buckets') is null then
    raise exception 'Supabase Storage belum tersedia pada proyek ini. Aktifkan Storage pada Supabase Dashboard.';
  end if;
end;
$$;

-- 1. Tabel metadata sertifikat.
create table if not exists public.berlian_certificates (
  id uuid primary key default gen_random_uuid(),
  certificate_number text not null unique
    check (certificate_number ~ '^BLN-2027-[A-HJ-NP-Z2-9]{16}$'),
  recipient_name text not null
    check (length(trim(recipient_name)) between 2 and 120),
  recipient_name_normalized text
    generated always as (lower(btrim(recipient_name))) stored,
  certificate_type text not null default 'Peserta',
  issued_at date not null default current_date,
  file_path text not null unique,
  file_name text not null,
  file_size bigint not null check (file_size between 1 and 5242880),
  uploaded_by uuid references auth.users(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists berlian_certificates_recipient_idx
  on public.berlian_certificates (recipient_name_normalized);
create index if not exists berlian_certificates_created_idx
  on public.berlian_certificates (created_at desc);

alter table public.berlian_certificates enable row level security;
revoke all on table public.berlian_certificates from anon, authenticated;
grant select, insert, update, delete on table public.berlian_certificates to authenticated;

-- 2. Metadata hanya dapat dilihat/dikelola oleh Admin dan Editor.
drop policy if exists "Admin editor membaca sertifikat BERLIAN" on public.berlian_certificates;
drop policy if exists "Admin editor menambah sertifikat BERLIAN" on public.berlian_certificates;
drop policy if exists "Admin editor mengubah sertifikat BERLIAN" on public.berlian_certificates;
drop policy if exists "Admin editor menghapus sertifikat BERLIAN" on public.berlian_certificates;

create policy "Admin editor membaca sertifikat BERLIAN"
on public.berlian_certificates
for select to authenticated
using ((select private.has_any_role(array['admin', 'editor'])));

create policy "Admin editor menambah sertifikat BERLIAN"
on public.berlian_certificates
for insert to authenticated
with check (
  (select private.has_any_role(array['admin', 'editor']))
  and uploaded_by = (select auth.uid())
);

create policy "Admin editor mengubah sertifikat BERLIAN"
on public.berlian_certificates
for update to authenticated
using ((select private.has_any_role(array['admin', 'editor'])))
with check ((select private.has_any_role(array['admin', 'editor'])));

create policy "Admin editor menghapus sertifikat BERLIAN"
on public.berlian_certificates
for delete to authenticated
using ((select private.has_any_role(array['admin'])));

-- 3. Bucket privat untuk file PDF (maksimal 5 MB, hanya MIME PDF).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'berlian-certificates',
  'berlian-certificates',
  false,
  5242880,
  array['application/pdf']
)
on conflict (id) do update
set public = false,
    file_size_limit = 5242880,
    allowed_mime_types = array['application/pdf'];

-- 4. Kebijakan Storage. Hanya Admin/Editor yang dapat melakukan operasi bucket.
drop policy if exists "Admin editor membaca file sertifikat" on storage.objects;
drop policy if exists "Admin editor mengunggah file sertifikat" on storage.objects;
drop policy if exists "Admin editor memperbarui file sertifikat" on storage.objects;
drop policy if exists "Admin editor menghapus file sertifikat" on storage.objects;

create policy "Admin editor membaca file sertifikat"
on storage.objects
for select to authenticated
using (
  bucket_id = 'berlian-certificates'
  and (select private.has_any_role(array['admin', 'editor']))
);

create policy "Admin editor mengunggah file sertifikat"
on storage.objects
for insert to authenticated
with check (
  bucket_id = 'berlian-certificates'
  and (storage.foldername(name))[1] = 'berlian-2027'
  and (select private.has_any_role(array['admin', 'editor']))
);

create policy "Admin editor memperbarui file sertifikat"
on storage.objects
for update to authenticated
using (
  bucket_id = 'berlian-certificates'
  and (select private.has_any_role(array['admin', 'editor']))
)
with check (
  bucket_id = 'berlian-certificates'
  and (select private.has_any_role(array['admin', 'editor']))
);

create policy "Admin editor menghapus file sertifikat"
on storage.objects
for delete to authenticated
using (
  bucket_id = 'berlian-certificates'
  and (select private.has_any_role(array['admin', 'editor']))
);

-- 5. Trigger updated_at khusus tabel sertifikat.
create or replace function public.set_berlian_certificates_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

revoke all on function public.set_berlian_certificates_updated_at() from public, anon, authenticated;
drop trigger if exists berlian_certificates_set_updated_at on public.berlian_certificates;
create trigger berlian_certificates_set_updated_at
before update on public.berlian_certificates
for each row execute function public.set_berlian_certificates_updated_at();

-- SELESAI: periksa tabel public.berlian_certificates dan bucket berlian-certificates.
