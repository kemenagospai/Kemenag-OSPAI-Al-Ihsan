# Deploy Notulensi Rapat V1.5 — Tahap Pertama

Patch ini dibuat dari source repository pada commit `08e2bc6` dan hanya mengembangkan modul Notulensi Rapat.

## Fitur dalam patch

- Tambah dan edit data rapat.
- Daftar, pencarian teks, dan filter notulensi aktif/arsip.
- Arsipkan dan pulihkan notulensi.
- Hapus notulensi beserta lampiran yang terkait.
- Unggah satu lampiran per notulensi (PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, TXT, JPG/JPEG, PNG, WEBP), maksimal 20 MB.
- Bucket privat; file dibuka melalui signed URL sementara selama lima menit.
- Admin/Editor dapat mengelola data. Bendahara dapat membaca dan mengunduh.

## A. Siapkan database Supabase terlebih dahulu

1. Buka Supabase Dashboard untuk proyek yang digunakan website.
2. Buka **SQL Editor** → **New query**.
3. Salin seluruh isi `supabase/migrations/003_meeting_minutes.sql`, lalu jalankan sekali.
4. Pastikan query selesai tanpa error.
5. Jalankan isi `supabase/diagnostics/check_meeting_minutes.sql`.

Hasil pemeriksaan yang diharapkan:

- `meeting_minutes_table` = `meeting_minutes`
- `rls_enabled` = `true`
- `bucket_is_public` = `false`
- `bucket_file_size_limit` = `20971520`
- `table_policy_count` = `4`
- `storage_policy_count` = `4`

Jangan menjalankan ulang migration `001` atau `002`. Migration `003` adalah tambahan khusus Notulensi.

## B. Terapkan file website

Ekstrak patch ke root repository lokal dan izinkan file dengan path yang sama untuk ditimpa. Patch tidak mengganti `assets/js/supabase-config.js`, jadi Project URL, publishable key, dan alias login tetap dipertahankan.

File yang diperbarui/ditambahkan:

- `notulensi.html`
- `assets/css/notulensi.css` (baru)
- `assets/js/notulensi.js` (baru)
- `assets/js/supabase-client.js`
- `supabase/migrations/003_meeting_minutes.sql` (baru)
- `supabase/diagnostics/check_meeting_minutes.sql` (baru)
- `README.md`
- `DEPLOY-NOTULENSI-V1.5.md` (baru)

## C. Periksa dan publikasikan

Di PowerShell, dari root repository:

```powershell
git status -sb
git diff --check
node --check assets/js/notulensi.js
node --check assets/js/supabase-client.js
```

Pastikan tidak ada perubahan pada modul Uang Kas, Dokumentasi, atau Arsip. Setelah pemeriksaan dan uji lokal berhasil:

```powershell
git add notulensi.html assets/css/notulensi.css assets/js/notulensi.js assets/js/supabase-client.js README.md DEPLOY-NOTULENSI-V1.5.md supabase/migrations/003_meeting_minutes.sql supabase/diagnostics/check_meeting_minutes.sql
git diff --cached --check
git commit -m "Add meeting minutes management and private uploads"
git push origin main
```

## D. Uji pada website

1. Login sebagai Admin atau Editor.
2. Buka halaman Notulensi Rapat.
3. Tambah satu rapat dengan dokumen PDF kecil.
4. Pastikan rapat muncul dan lampiran dapat dibuka.
5. Uji pencarian, edit, arsipkan, filter arsip, pulihkan, lalu hapus data uji.
6. Login sebagai Bendahara untuk memastikan data dapat dibaca/diunduh tetapi tombol pengelolaan tidak tersedia.

Pengujian koneksi Supabase sebenarnya baru dapat dilakukan setelah migration `003` dijalankan pada proyek Supabase yang dipakai website.
