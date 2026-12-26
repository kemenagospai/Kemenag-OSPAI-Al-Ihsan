-- Kemenag OSPAI V1.5 — Modul Notulensi Rapat
-- Jalankan SETELAH migration 001 dan 002 berhasil.
-- Tabel dan lampiran bersifat privat; pembacaan untuk admin/editor/bendahara,
-- sedangkan pembuatan, perubahan, pengarsipan, dan penghapusan untuk admin/editor.

begin;

do $$
begin
  if to_regclass('public.profiles') is null then
    raise exception 'Tabel public.profiles belum tersedia. Jalankan migration 001 terlebih dahulu.';
  end if;
  if to_regprocedure('private.has_any_role(text[])') is null then
    raise exception 'Fungsi private.has_any_role(text[]) belum tersedia. Jalankan migration 001 terlebih dahulu.';
  end if;
  if to_regclass('storage.objects') is null or to_regclass('storage.buckets') is null then
    raise exception 'Supabase Storage belum tersedia atau belum aktif.';
  end if;
end;
$$;

create table if not exists public.meeting_minutes (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 3 and 160),
  meeting_date date not null,
  meeting_time time,
  location text,
  chairperson text,
  secretary text,
  attendees text not null default '',
  agenda text not null default '',
  discussion text not null default '',
  decisions text not null default '',
  follow_up text not null default '',
  status text not null default 'active' check (status in ('active', 'archived')),
  attachment_path text,
  attachment_name text,
  attachment_mime text,
  attachment_size bigint check (attachment_size is null or attachment_size between 1 and 20971520),
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint meeting_minutes_attachment_metadata_complete check (
    (attachment_path is null and attachment_name is null and attachment_mime is null and attachment_size is null)
    or
    (attachment_path is not null and attachment_name is not null and attachment_mime is not null and attachment_size is not null)
  )
);

create index if not exists meeting_minutes_date_idx
  on public.meeting_minutes (meeting_date desc, created_at desc);
create index if not exists meeting_minutes_status_date_idx
  on public.meeting_minutes (status, meeting_date desc);

alter table public.meeting_minutes enable row level security;
revoke all on table public.meeting_minutes from anon, authenticated;
grant select, insert, update, delete on table public.meeting_minutes to authenticated;

drop policy if exists "Pengurus membaca notulensi rapat" on public.meeting_minutes;
drop policy if exists "Admin editor menambah notulensi rapat" on public.meeting_minutes;
drop policy if exists "Admin editor mengubah notulensi rapat" on public.meeting_minutes;
drop policy if exists "Admin editor menghapus notulensi rapat" on public.meeting_minutes;

create policy "Pengurus membaca notulensi rapat"
on public.meeting_minutes for select to authenticated
using ((select private.has_any_role(array['admin', 'editor', 'treasurer'])));

create policy "Admin editor menambah notulensi rapat"
on public.meeting_minutes for insert to authenticated
with check ((select private.has_any_role(array['admin', 'editor'])));

create policy "Admin editor mengubah notulensi rapat"
on public.meeting_minutes for update to authenticated
using ((select private.has_any_role(array['admin', 'editor'])))
with check ((select private.has_any_role(array['admin', 'editor'])));

create policy "Admin editor menghapus notulensi rapat"
on public.meeting_minutes for delete to authenticated
using ((select private.has_any_role(array['admin', 'editor'])));

-- Bucket privat: maksimal 20 MiB per lampiran.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'meeting-minutes',
  'meeting-minutes',
  false,
  20971520,
  array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain',
    'image/jpeg',
    'image/png',
    'image/webp'
  ]
)
on conflict (id) do update
set public = false,
    file_size_limit = 20971520,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Pengurus membaca lampiran notulensi" on storage.objects;
drop policy if exists "Admin editor mengunggah lampiran notulensi" on storage.objects;
drop policy if exists "Admin editor memperbarui lampiran notulensi" on storage.objects;
drop policy if exists "Admin editor menghapus lampiran notulensi" on storage.objects;

create policy "Pengurus membaca lampiran notulensi"
on storage.objects for select to authenticated
using (
  bucket_id = 'meeting-minutes'
  and (select private.has_any_role(array['admin', 'editor', 'treasurer']))
);

create policy "Admin editor mengunggah lampiran notulensi"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'meeting-minutes'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and (select private.has_any_role(array['admin', 'editor']))
);

create policy "Admin editor memperbarui lampiran notulensi"
on storage.objects for update to authenticated
using (
  bucket_id = 'meeting-minutes'
  and (select private.has_any_role(array['admin', 'editor']))
)
with check (
  bucket_id = 'meeting-minutes'
  and (select private.has_any_role(array['admin', 'editor']))
);

create policy "Admin editor menghapus lampiran notulensi"
on storage.objects for delete to authenticated
using (
  bucket_id = 'meeting-minutes'
  and (select private.has_any_role(array['admin', 'editor']))
);

-- Gunakan trigger timestamp generik dari migration 001.
drop trigger if exists meeting_minutes_set_updated_at on public.meeting_minutes;
create trigger meeting_minutes_set_updated_at
before update on public.meeting_minutes
for each row execute function public.set_updated_at();

commit;
