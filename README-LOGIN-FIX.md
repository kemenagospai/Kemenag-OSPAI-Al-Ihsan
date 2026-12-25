# Perbaikan login Kemenag OSPAI V1.2.3.2

## Penyebab pesan pada screenshot
Pesan `Username belum dipetakan ke email admin` muncul karena `loginAliases["kemenag.id"]` masih kosong. Itu terjadi sebelum Supabase menerima permintaan login, sehingga bukan indikasi bahwa password salah.

Paket ini sudah mengisi alias:
- Username: `kemenag.id`
- Email akun Auth yang tampak pada screenshot: `kemenagospai@gmail.com`

Kode login juga menerima alamat email langsung sebagai alternatif. Password tidak disimpan dalam kode.

## Langkah aktivasi
1. Pastikan akun `kemenagospai@gmail.com` sudah dibuat melalui Supabase Dashboard → Authentication → Users. Jika belum, buat user di sana dan tetapkan password baru yang kuat.
2. Buka SQL Editor dan jalankan `supabase/setup/create_admin_profile.sql`.
3. Pastikan query terakhir menampilkan username `kemenag.id` dan role `admin`.
4. Commit dan push file `assets/js/supabase-config.js` serta `assets/js/supabase-client.js` ke root repository GitHub Pages. Jika menggunakan ZIP patch, gabungkan folder `assets/` dan `supabase/` dengan repository yang ada; jangan mengganti semua file lain jika sudah ada perubahan lokal.
5. Setelah GitHub Pages deploy selesai, lakukan hard refresh (Ctrl+F5).
6. Login dengan username `kemenag.id` dan password yang ditetapkan untuk akun Supabase Auth. Email `kemenagospai@gmail.com` juga dapat digunakan langsung sebagai alternatif.

## Hal penting
- SQL ini membuat/memperbarui row `public.profiles`, bukan membuat Auth user dan bukan menetapkan password.
- Jangan menanam password di SQL, HTML, atau JavaScript.
- Jangan pernah menaruh `sb_secret_*` atau `service_role` key di browser/repository.
- Jika alamat email Auth yang sebenarnya berbeda dari `kemenagospai@gmail.com`, ubah email tersebut di file SQL dan `supabase-config.js` agar sama dengan email pada Authentication → Users.
