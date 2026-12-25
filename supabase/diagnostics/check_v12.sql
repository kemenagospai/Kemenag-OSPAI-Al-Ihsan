-- Jalankan SETELAH migration berhasil. Query ini hanya membaca data.
select 'profiles' as table_name, count(*) as row_count from public.profiles
union all
select 'events', count(*) from public.events
union all
select 'tarawih_schedules', count(*) from public.tarawih_schedules;

select id, title, start_date, end_date, dates, is_published
from public.events
order by start_date;

select service_date, imam_name
from public.tarawih_schedules
order by service_date;

select schemaname, tablename, policyname, roles, cmd
from pg_policies
where schemaname = 'public'
  and tablename in ('profiles', 'events', 'tarawih_schedules')
order by tablename, policyname;
