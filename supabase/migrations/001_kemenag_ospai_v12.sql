-- Kemenag OSPAI V1.2 - fresh-project migration
-- Jalankan pada proyek Supabase baru melalui SQL Editor.
-- Aman dijalankan ulang pada skema ini: policy dan trigger diganti secara eksplisit.
-- Tidak menggunakan API secret key dan tidak menyimpan password.

begin;

create schema if not exists private;
grant usage on schema public to anon, authenticated;
grant usage on schema private to authenticated;

-- 1. Profil pengurus. Buat user Auth terlebih dahulu, lalu masukkan UUID ke tabel ini.
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  display_name text not null,
  role text not null check (role in ('admin', 'editor', 'treasurer')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
revoke all on table public.profiles from anon, authenticated;
grant select on table public.profiles to authenticated;

-- Helper security-definer menghindari policy recursion saat memeriksa peran.
create or replace function private.has_any_role(allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.user_id = (select auth.uid())
      and p.role = any (allowed_roles)
  );
$$;

revoke all on function private.has_any_role(text[]) from public, anon;
grant execute on function private.has_any_role(text[]) to authenticated;

drop policy if exists "Pengurus membaca profilnya sendiri" on public.profiles;
drop policy if exists "Admin membaca seluruh profil" on public.profiles;
create policy "Pengurus membaca profilnya sendiri"
on public.profiles for select to authenticated
using ((select auth.uid()) = user_id);
create policy "Admin membaca seluruh profil"
on public.profiles for select to authenticated
using ((select private.has_any_role(array['admin'])));

-- 2. Agenda kegiatan.
create table if not exists public.events (
  id text primary key,
  title text not null check (length(trim(title)) between 1 and 150),
  category text not null default 'Kegiatan',
  description text not null default '',
  start_date date not null,
  end_date date not null,
  dates date[] not null default '{}',
  event_time text,
  location text,
  responsible text,
  is_published boolean not null default true,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint events_valid_date_range check (end_date >= start_date)
);

create index if not exists events_start_date_idx on public.events (start_date);
create index if not exists events_published_idx on public.events (is_published, start_date);
alter table public.events enable row level security;
revoke all on table public.events from anon, authenticated;
grant select on table public.events to anon, authenticated;
grant insert, update, delete on table public.events to authenticated;

drop policy if exists "Publik membaca agenda terbit" on public.events;
drop policy if exists "Admin dan editor membaca seluruh agenda" on public.events;
drop policy if exists "Admin dan editor menambah agenda" on public.events;
drop policy if exists "Admin dan editor mengubah agenda" on public.events;
drop policy if exists "Admin dan editor menghapus agenda" on public.events;
create policy "Publik membaca agenda terbit"
on public.events for select to anon, authenticated
using (is_published = true);
create policy "Admin dan editor membaca seluruh agenda"
on public.events for select to authenticated
using ((select private.has_any_role(array['admin', 'editor'])));
create policy "Admin dan editor menambah agenda"
on public.events for insert to authenticated
with check ((select private.has_any_role(array['admin', 'editor'])));
create policy "Admin dan editor mengubah agenda"
on public.events for update to authenticated
using ((select private.has_any_role(array['admin', 'editor'])))
with check ((select private.has_any_role(array['admin', 'editor'])));
create policy "Admin dan editor menghapus agenda"
on public.events for delete to authenticated
using ((select private.has_any_role(array['admin', 'editor'])));

-- Agenda awal sesuai tanggal yang diberikan pengurus.
insert into public.events
  (id, title, category, description, start_date, end_date, dates, is_published)
values
  ('haul', 'Haul', 'Kegiatan Keagamaan', 'Agenda Haul Pondok Pesantren Al-Ihsan.', '2027-01-07', '2027-01-07', '{}', true),
  ('nisfu-syaban', 'Nisfu Syaban', 'Momen Islami', 'Peringatan Nisfu Syaban di lingkungan Pondok Pesantren Al-Ihsan.', '2027-01-22', '2027-01-22', '{}', true),
  ('milad-isra-miraj', 'Malam Puncak Milad Al-Ihsan dan Isra Mi''raj', 'Peringatan & Milad', 'Malam puncak Milad Pondok Pesantren Al-Ihsan dan peringatan Isra Mi''raj.', '2027-01-30', '2027-01-30', '{}', true),
  ('berlian', 'BERLIAN 2027', 'Program Unggulan', 'Kegiatan BERLIAN Kemenag OSPAI berlangsung pada 10 Februari sampai 3 Maret 2027.', '2027-02-10', '2027-03-03', '{}', true),
  ('ziarah-kubro', 'Ziarah Kubro', 'Kegiatan Keagamaan', 'Agenda Ziarah Kubro bersama keluarga besar Pondok Pesantren Al-Ihsan.', '2027-04-11', '2027-04-11', '{}', true),
  ('istighosah', 'Istighosah', 'Kegiatan Rutin', 'Agenda Istighosah Kemenag OSPAI pada tiga tanggal tahun 2027.', '2027-01-22', '2027-06-17', array['2027-01-22'::date, '2027-04-08'::date, '2027-06-17'::date], true)
on conflict (id) do nothing;

-- 3. Jadwal imam Tarawih BERLIAN: 22 tanggal, 10 Februari s.d. 3 Maret 2027.
create table if not exists public.tarawih_schedules (
  service_date date primary key,
  imam_name text,
  notes text,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint tarawih_date_in_berlian check (service_date between '2027-02-10' and '2027-03-03')
);

alter table public.tarawih_schedules enable row level security;
revoke all on table public.tarawih_schedules from anon, authenticated;
grant select on table public.tarawih_schedules to anon, authenticated;
grant insert, update, delete on table public.tarawih_schedules to authenticated;

drop policy if exists "Publik membaca jadwal imam" on public.tarawih_schedules;
drop policy if exists "Admin dan editor menambah jadwal imam" on public.tarawih_schedules;
drop policy if exists "Admin dan editor mengubah jadwal imam" on public.tarawih_schedules;
drop policy if exists "Admin dan editor menghapus jadwal imam" on public.tarawih_schedules;
create policy "Publik membaca jadwal imam"
on public.tarawih_schedules for select to anon, authenticated
using (true);
create policy "Admin dan editor menambah jadwal imam"
on public.tarawih_schedules for insert to authenticated
with check ((select private.has_any_role(array['admin', 'editor'])));
create policy "Admin dan editor mengubah jadwal imam"
on public.tarawih_schedules for update to authenticated
using ((select private.has_any_role(array['admin', 'editor'])))
with check ((select private.has_any_role(array['admin', 'editor'])));
create policy "Admin dan editor menghapus jadwal imam"
on public.tarawih_schedules for delete to authenticated
using ((select private.has_any_role(array['admin', 'editor'])));

insert into public.tarawih_schedules (service_date)
select generated_date::date
from generate_series(
  timestamp '2027-02-10 00:00:00',
  timestamp '2027-03-03 00:00:00',
  interval '1 day'
) as generated(generated_date)
on conflict (service_date) do nothing;

-- 4. Trigger updated_at.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
revoke all on function public.set_updated_at() from public, anon, authenticated;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles
for each row execute function public.set_updated_at();
drop trigger if exists events_set_updated_at on public.events;
create trigger events_set_updated_at before update on public.events
for each row execute function public.set_updated_at();
drop trigger if exists tarawih_set_updated_at on public.tarawih_schedules;
create trigger tarawih_set_updated_at before update on public.tarawih_schedules
for each row execute function public.set_updated_at();

commit;
