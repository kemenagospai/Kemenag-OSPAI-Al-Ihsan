# Kemenag OSPAI Al-Ihsan — V1.2.3 GitHub Pages

Paket ini disiapkan untuk repository GitHub Pages `ilhamyudapratama027-svg/kemenagospai` dan path proyek `/kemenagospai/`.

## Perubahan V1.2.3
- `index.html` menjadi halaman login pertama.
- Login memakai Supabase Auth; username alias `kemenag.id` dipetakan ke email admin Supabase.
- Setelah login berhasil, pengguna masuk ke `home.html`.
- Seluruh halaman menggunakan tautan relatif sehingga cocok pada GitHub Pages project site `/kemenagospai/`.
- Profil, Visi-Misi, Anggota, Agenda, Detail Agenda, BERLIAN, Notulensi, Uang Kas, Dokumentasi, Arsip, dan Dashboard Admin dipisahkan ke halaman masing-masing.
- Menu mobile menggunakan tombol hamburger dan submenu klik yang terbuka ke bawah serta dapat digulir.
- Agenda dan jadwal imam menggunakan tabel Supabase yang sudah dibuat pada migrasi V1.2.
- File kredensial: URL dan publishable key proyek telah diisi. Email admin masih perlu dimasukkan setelah akun Auth dibuat.

## Penting: migrasi database
Kamu sudah menginformasikan bahwa SQL Migration telah dijalankan di proyek Supabase. Karena itu, **jangan jalankan ulang `001_kemenag_ospai_v12.sql` sekarang**. Jalankan file pemeriksaan `supabase/diagnostics/check_v12.sql` untuk memastikan tabel dan data tersedia.

Jika belum membuat akun admin:
1. Buka Supabase Dashboard → Authentication → Users → Add user.
2. Buat akun menggunakan email yang dapat diakses organisasi dan tetapkan password baru yang kuat.
3. Salin UUID user tersebut.
4. Isi UUID pada `supabase/setup/create_admin_profile_template.sql`, lalu jalankan SQL tersebut satu kali.
5. Buka `assets/js/supabase-config.js` dan isi email pada `loginAliases["kemenag.id"]` dengan email yang sama.
6. Jangan memasukkan password ke JavaScript atau repository.

Username tampilan `kemenag.id` bukan metode login native Supabase. Aplikasi menerjemahkannya menjadi email, lalu memanggil `signInWithPassword`. Supabase mendukung sign-in password menggunakan email atau nomor telepon. Referensi: https://supabase.com/docs/reference/javascript/auth-signinwithpassword

## Deploy ke GitHub Pages
1. Unduh ZIP dan ekstrak.
2. Buka folder `kemenag-ospai-v1.2.3-github` di VS Code.
3. Periksa `assets/js/supabase-config.js`; isi email admin setelah user Auth dibuat.
4. Salin seluruh isi folder (termasuk `index.html`, `assets/`, `.nojekyll`, dan `404.html`) ke root repository `kemenagospai`.
5. Commit dan push ke branch yang dipakai GitHub Pages.
6. Pastikan repository Settings → Pages menggunakan branch publikasi yang benar dan folder `/ (root)` atau lokasi folder tempat file disalin.
7. Setelah deployment selesai, buka `https://ilhamyudapratama027-svg.github.io/kemenagospai/`.

GitHub Pages menerbitkan file statis dari branch dan folder yang dipilih. Link dan aset dalam proyek ini menggunakan path relatif agar cocok dengan subpath repository. Dokumentasi: https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site

## Struktur halaman
- `index.html` — login.
- `home.html` — dashboard/beranda setelah login.
- `profil.html`, `visi-misi.html`, `anggota.html` — halaman profil terpisah.
- `agenda.html`, `agenda-detail.html` — kalender dan detail agenda.
- `berlian.html` — 22 slot jadwal imam 10 Februari–3 Maret 2027 dan area E-Sertifikat.
- `notulensi.html` — modul Notulensi Rapat dengan tambah, edit, pencarian, arsip, dan lampiran privat melalui Supabase Storage (V1.5 tahap pertama).
- `uang-kas.html` — Buku Kas Divisi V1.6 (pemasukan, pengeluaran, saldo, bukti privat, dan audit), diterapkan setelah migration 004.
- `dokumentasi.html`, `arsip.html` — halaman modul terpisah yang masih menunggu tahap pengembangan masing-masing.
- `admin.html` — dashboard ringkas pengurus.
- `assets/js/` — Supabase client, auth guard, login, navigasi, halaman, dashboard.
- `assets/images/pondok-al-ihsan.webp` — foto pesantren opsional; salin foto dari versi sebelumnya ke lokasi ini jika ingin menampilkannya pada halaman login.
- `supabase/` — migration, diagnostik, dan template profil admin.


## Notulensi Rapat V1.5 — instalasi tahap pertama

Sebelum halaman Notulensi dipublikasikan, jalankan SQL berikut pada Supabase Dashboard → SQL Editor:

`supabase/migrations/003_meeting_minutes.sql`

Migration ini membuat tabel `public.meeting_minutes`, mengaktifkan Row Level Security (RLS), dan membuat bucket privat `meeting-minutes` dengan batas 20 MB per file. Setelah migration berhasil, jalankan pemeriksaan baca-saja `supabase/diagnostics/check_meeting_minutes.sql`.

Hak akses modul:
- Admin dan Editor: tambah, ubah, arsip/pulihkan, hapus notulensi, serta unggah lampiran.
- Bendahara: baca notulensi dan membuka lampiran; tidak dapat mengubah data.
- Lampiran tidak memiliki URL publik. Aplikasi membuat signed URL sementara selama 5 menit setelah pengurus yang berhak meminta file.

Format lampiran yang didukung: PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, TXT, JPG/JPEG, PNG, dan WEBP. Batas ukuran satu file adalah 20 MB.

Jika migration belum dijalankan, halaman akan menampilkan pesan bahwa tabel/bucket belum siap. Jangan mengubah `assets/js/supabase-config.js` ketika menerapkan patch ini; pertahankan Project URL, publishable key, dan alias login yang sudah digunakan.

## Keamanan
- Publishable key memang digunakan pada browser; aktifkan RLS dan pertahankan privilege minimum.
- Jangan menyertakan `sb_secret_*`, `service_role`, password database, atau password akun pada frontend/repository.
- Screenshot sebelumnya menampilkan Secret Key. Anggap key itu terekspos dan rotasi/hapus dari Supabase Settings → API Keys → Secret keys. Tidak ada secret key yang dimasukkan ke paket ini.
- Halaman internal diberi `noindex` dan `robots.txt` melarang crawling. Ini bukan pengganti autentikasi/RLS. GitHub Pages adalah hosting statis: HTML/JS dapat dibaca publik; jangan menaruh data sensitif langsung di file halaman.
- Proteksi data nyata dilakukan dengan Supabase Auth dan RLS. Auth guard pada halaman hanya mengatur pengalaman navigasi, bukan menjadi satu-satunya lapisan keamanan.

## Batasan V1.2.3
- Form tambah agenda dan penyimpanan jadwal imam aktif setelah role admin/editor terbaca dan Supabase terhubung.
- Notulensi Rapat telah dikembangkan pada V1.5 tahap pertama. Uang Kas Divisi V1.6 sedang disiapkan pada branch feature terpisah dan belum digabungkan ke main. Dokumentasi dan Arsip masih menunggu tahap pengembangan masing-masing. Upload E-Sertifikat belum termasuk pada tahap ini.
- Belum ada verifikasi email reset-password UI, manajemen pengguna, atau pendaftaran publik.
- Foto pesantren perlu ditempatkan di `assets/images/pondok-al-ihsan.webp` jika ingin digunakan kembali sebagai gambar banner. Paket ini menyediakan layout yang tetap utuh tanpa bergantung pada foto.


## GitHub Pages: pemulihan tampilan tanpa CSS

Jika website hanya menampilkan HTML polos, stylesheet tidak termuat. Pastikan file `assets/css/style.css` benar-benar ada pada root repository dalam folder huruf kecil `assets/css/`, dan seluruh JavaScript tersedia pada `assets/js/`. Pada GitHub Pages project site, file tersebut harus dapat dibuka di `https://USERNAME.github.io/REPOSITORY/assets/css/style.css`. Upload seluruh isi ZIP ke root repository (jangan membuat subfolder `kemenag-ospai-v1.2.3-github/` tambahan). Gunakan Settings → Pages → branch publikasi → `/(root)`. Setelah deployment, lakukan hard refresh `Ctrl+F5`.


## Uang Kas Divisi V1.6

Source pengembangan Uang Kas berada pada branch \`feature/uang-kas-v1.6\`. Setelah pemeriksaan source dan uji penerimaan, jalankan \`supabase/migrations/004_cash_management.sql\` SETELAH migration 001, 002, dan 003 sukses. Lalu jalankan \`supabase/diagnostics/check_cash_management.sql\`.

Modul hanya dapat diakses Admin dan Bendahara. Saldo dihitung dari transaksi berstatus \`posted\`, bukti disimpan privat dalam bucket \`cash-transaction-receipts\`, dan pembatalan transaksi hanya dapat dilakukan Admin dengan alasan. Transaksi tidak dihapus permanen. Rincian pemasangan dan pengujian ada di \`DEPLOY-UANG-KAS-V1.6.md\`.
