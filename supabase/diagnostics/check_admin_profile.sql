-- Pemeriksaan baca-saja untuk akun admin.
SELECT
  u.id AS auth_user_id,
  u.email,
  u.email_confirmed_at,
  p.username,
  p.display_name,
  p.role
FROM auth.users AS u
LEFT JOIN public.profiles AS p ON p.user_id = u.id
WHERE lower(u.email) = lower('kemenagospai@gmail.com');
