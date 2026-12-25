-- KEMENAG OSPAI: membuat/memperbarui profil admin setelah akun Auth dibuat.
-- Jalankan di Supabase SQL Editor.
-- Prasyarat: Authentication > Users sudah memiliki user dengan email kemenagospai@gmail.com.
-- Script ini TIDAK membuat password atau user Auth; pembuatan user dilakukan di Dashboard Auth.
-- Aman dijalankan ulang untuk UUID yang sama.

DO $$
DECLARE
  v_admin_email text := 'kemenagospai@gmail.com';
  v_admin_user_id uuid;
  v_username_owner uuid;
BEGIN
  IF to_regclass('public.profiles') IS NULL THEN
    RAISE EXCEPTION 'Tabel public.profiles belum ada. Jalankan migration V1.2 terlebih dahulu.';
  END IF;

  SELECT id
    INTO v_admin_user_id
    FROM auth.users
   WHERE lower(email) = lower(v_admin_email)
   ORDER BY created_at DESC
   LIMIT 1;

  IF v_admin_user_id IS NULL THEN
    RAISE EXCEPTION 'Akun % belum ditemukan di Authentication > Users. Buat user Auth terlebih dahulu, lalu jalankan SQL ini kembali.', v_admin_email;
  END IF;

  SELECT user_id
    INTO v_username_owner
    FROM public.profiles
   WHERE lower(username) = 'kemenag.id'
     AND user_id <> v_admin_user_id
   LIMIT 1;

  IF v_username_owner IS NOT NULL THEN
    RAISE EXCEPTION 'Username kemenag.id sudah dimiliki UUID user lain (%). Periksa tabel profiles sebelum melanjutkan.', v_username_owner;
  END IF;

  INSERT INTO public.profiles (user_id, username, display_name, role)
  VALUES (v_admin_user_id, 'kemenag.id', 'Admin Kemenag OSPAI', 'admin')
  ON CONFLICT (user_id) DO UPDATE
    SET username = EXCLUDED.username,
        display_name = EXCLUDED.display_name,
        role = EXCLUDED.role,
        updated_at = now();
END
$$;

-- Konfirmasi bahwa profil admin terdaftar.
SELECT
  p.user_id,
  p.username,
  p.display_name,
  p.role,
  u.email
FROM public.profiles AS p
JOIN auth.users AS u ON u.id = p.user_id
WHERE lower(u.email) = lower('kemenagospai@gmail.com');
