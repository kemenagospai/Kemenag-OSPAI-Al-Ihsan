# Kemenag OSPAI V1.3.1 — Patch E-Sertifikat untuk GitHub Pages

Target repository yang benar (sesuai halaman GitHub Pages saat ini):

`https://github.com/kemenagospai/Kemenag-OSPAI-Al-Ihsan`

URL publik:

`https://kemenagospai.github.io/Kemenag-OSPAI-Al-Ihsan/`

Origin browser untuk CORS (tanpa path repository):

`https://kemenagospai.github.io`

## Penting

- Patch ini hanya berisi file yang perlu ditambahkan/diganti. Ini **bukan** salinan penuh website.
- SQL Migration `002_berlian_certificates.sql` sudah dilaporkan SUCCESS oleh pengelola. **Jangan jalankan migration 002 lagi.**
- Patch ini tidak mengubah `assets/js/supabase-config.js`. Pertahankan Project URL, publishable key, dan alias `kemenag.id` yang sudah berhasil dipakai login.
- Tidak ada password, service-role key, atau secret key dalam patch.

## 1. Salin file ke repository lokal

Unduh ZIP patch dan ekstrak. Salin file berdasarkan path relatif ke root clone repository `Kemenag-OSPAI-Al-Ihsan`:

| File di patch | Tindakan pada repository |
|---|---|
| `berlian.html` | Ganti file lama di root repository |
| `e-sertifikat.html` | Tambahkan file baru di root |
| `assets/css/berlian-certificates.css` | Tambahkan file CSS baru |
| `assets/js/berlian-certificates.js` | Tambahkan file JavaScript baru |
| `supabase/functions/lookup-berlian-certificate/index.ts` | Tambahkan Edge Function baru |
| `supabase/diagnostics/check_berlian_certificates.sql` | Tambahkan query pemeriksaan baca-saja |

Jangan menghapus atau mengganti `assets/js/supabase-config.js`, `supabase-client.js`, `auth-guard.js`, `site-nav.js`, `pages.js`, CSS utama, ataupun file agenda lain.

## 2. Periksa dependency front-end

`berlian.html` menggunakan file yang sudah ada pada repository:

- `assets/js/supabase-config.js`
- `assets/js/supabase-client.js`
- `assets/js/auth-guard.js`
- `assets/js/site-nav.js`
- `assets/js/pages.js`

File patch menambahkan `assets/js/berlian-certificates.js` setelah `pages.js`.

Pastikan `assets/js/supabase-config.js` memiliki `url`, `publishableKey`, dan konfigurasi akun yang sudah terbukti berhasil login dengan username `kemenag.id`. Patch tidak menimpa konfigurasi itu.

## 3. Commit ke repository yang benar

Jika menggunakan Git di VS Code, dari root clone repository:

```bash
git status
git add berlian.html e-sertifikat.html assets/css/berlian-certificates.css assets/js/berlian-certificates.js supabase/functions/lookup-berlian-certificate/index.ts supabase/diagnostics/check_berlian_certificates.sql
git commit -m "Add BERLIAN certificate upload and lookup"
git push origin main
```

Jika menggunakan antarmuka GitHub:

1. Buka repository `kemenagospai/Kemenag-OSPAI-Al-Ihsan`.
2. Pastikan branch `main`.
3. Unggah `berlian.html` ke root untuk mengganti file lama.
4. Tambahkan `e-sertifikat.html` ke root.
5. Tambahkan dua file baru di folder `assets/css` dan `assets/js`.
6. Tambahkan Edge Function dan SQL diagnostics di path yang ditentukan.
7. Commit perubahan ke `main`.

GitHub Pages perlu menggunakan branch `main` dan folder root (`/(root)`) bila itu sumber publikasi yang saat ini dipilih di Settings → Pages. Periksa kembali pengaturan repository bila memakai sumber lain.

## 4. Deploy Edge Function ke Supabase (terpisah dari GitHub Pages)

GitHub Pages hanya menerbitkan HTML/CSS/JS. Edge Function harus dideploy ke proyek Supabase yang menyimpan tabel sertifikat.

Dari root repository, jalankan di terminal VS Code:

```bash
npx supabase login
npx supabase link --project-ref PROJECT_REF_ANDA
npx supabase functions deploy lookup-berlian-certificate --project-ref PROJECT_REF_ANDA --no-verify-jwt
```

Ganti `PROJECT_REF_ANDA` dengan project ref dari URL Supabase, yaitu bagian sebelum `.supabase.co`.

`--no-verify-jwt` diperlukan karena halaman pencarian penerima tidak meminta login portal; function tetap memverifikasi kecocokan nama lengkap dan kode akses acak berentropi tinggi sebelum mengeluarkan signed URL. Batasi origin CORS pada origin GitHub Pages yang disebut di atas. Jangan menghapus pengecekan nama + kode pada function.

Edge Function menggunakan environment bawaan Supabase `SUPABASE_URL` dan `SUPABASE_SECRET_KEYS` (memilih key bernama `default`) untuk operasi administratif server-side, dengan fallback ke variabel legacy `SUPABASE_SERVICE_ROLE_KEY`. Jangan menaruh secret tersebut pada file frontend atau GitHub.

## 5. Cek database tanpa menjalankan ulang SQL

Karena migration 002 sudah SUCCESS, jangan jalankan ulang migration. Untuk memeriksa struktur saat ini, buka Supabase SQL Editor dan jalankan file:

`supabase/diagnostics/check_berlian_certificates.sql`

Query tersebut hanya membaca: tabel, bucket, RLS, policies, dan jumlah sertifikat.

## 6. Uji setelah deployment

1. Tunggu GitHub Pages selesai menerbitkan commit `main`.
2. Buka `https://kemenagospai.github.io/Kemenag-OSPAI-Al-Ihsan/berlian.html` lalu lakukan hard refresh (`Ctrl+F5`).
3. Login harus tetap memakai `kemenag.id` seperti sebelumnya.
4. Pada halaman BERLIAN, panel upload tampil hanya untuk role `admin` dan `editor`.
5. Upload sebuah PDF uji maksimal 5 MB. Pastikan kode akses baru muncul satu kali dan disalin untuk penerima.
6. Buka `https://kemenagospai.github.io/Kemenag-OSPAI-Al-Ihsan/e-sertifikat.html` pada browser lain.
7. Masukkan nama penerima persis dan kode akses yang benar. Unduh harus menghasilkan PDF.
8. Coba kode salah. Sistem harus menolak pencarian tanpa membocorkan nama atau data sertifikat.

## Catatan keamanan

- Bucket `berlian-certificates` harus tetap private.
- Nama + kode akses diperlukan; jangan menampilkan daftar sertifikat untuk publik.
- Kode akses harus diberikan kepada penerima secara pribadi.
- Signed URL berlaku 5 menit. Siapa pun yang memegang URL bisa mengunduh sampai URL kedaluwarsa.
- Pastikan repository tidak berisi `service_role`, `sb_secret_*`, password, atau file `.env`.
