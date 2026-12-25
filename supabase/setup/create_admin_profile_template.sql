-- Jalankan SETELAH membuat user di Supabase Authentication > Users.
-- Ganti UUID di bawah dengan UUID user Auth. Jangan memasukkan password di SQL.
insert into public.profiles (user_id, username, display_name, role)
values (
  '9f56833d-6996-41ce-a193-1f6954c6ddde',
  'kemenag.id',
  'Admin Kemenag OSPAI',
  'admin'
)
on conflict (user_id) do update set
  username = excluded.username,
  display_name = excluded.display_name,
  role = excluded.role;
