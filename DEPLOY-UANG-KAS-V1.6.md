# Uang Kas Divisi V1.6 — Tahap Pengembangan

Implementasi dikembangkan pada branch \`feature/uang-kas-v1.6\`, tidak langsung ke \`main\`.

## Fitur
- Pencatatan pemasukan dan pengeluaran.
- Kategori transaksi, tanggal, nominal Rupiah, pihak terkait, dan keterangan.
- Satu bukti transaksi per catatan: PDF, JPG/JPEG, PNG, WEBP, maksimal 20 MiB.
- Bukti disimpan pada bucket privat \`cash-transaction-receipts\` dan dibuka lewat signed URL 5 menit.
- Ringkasan pemasukan, pengeluaran, serta saldo bersih berdasarkan rentang tanggal.
- Pencarian dan filter tanggal, jenis, status.
- Ekspor transaksi terfilter ke CSV.
- Riwayat audit otomatis untuk insert, update, dan pembatalan.
- Transaksi tidak dapat dihapus permanen. Pembatalan hanya oleh Admin dan wajib disertai alasan. Status voided dikecualikan dari saldo.
- Admin melihat dan mengelola semua transaksi. Bendahara dapat membuat dan mengubah transaksi miliknya sendiri. Editor tidak diberi akses ke data kas.

## File perubahan
- \`uang-kas.html\`
- \`assets/css/uang-kas.css\`
- \`assets/js/uang-kas.js\`
- \`assets/js/supabase-client.js\` (ditambah operasi Uang Kas; operasi Notulensi tetap dipertahankan)
- \`supabase/migrations/004_cash_management.sql\`
- \`supabase/diagnostics/check_cash_management.sql\`
- \`README.md\`

## Penerapan database (setelah patch ditinjau dan disetujui)
1. Pastikan migration \`001\`, \`002\`, dan \`003\` sudah sukses.
2. Pada Supabase Dashboard → SQL Editor, jalankan \`supabase/migrations/004_cash_management.sql\` satu kali.
3. Jalankan \`supabase/diagnostics/check_cash_management.sql\`.
4. Nilai yang diharapkan: tabel transaksi dan audit tersedia, kedua RLS aktif, bucket privat, batas file 20,971,520 bytes, tiga policy tabel kas, satu policy audit, tiga policy Storage.
5. Uji dengan data transaksi percobaan sebelum memasukkan catatan keuangan sesungguhnya.

## Uji fungsional
1. Login sebagai Admin, buat transaksi pemasukan tanpa lampiran.
2. Buat transaksi pengeluaran dengan bukti PDF/gambar yang kecil dan valid.
3. Periksa ringkasan saldo dan nilai CSV.
4. Buka bukti transaksi dari daftar.
5. Edit transaksi; pastikan riwayat audit bertambah.
6. Batalkan satu transaksi sebagai Admin dengan alasan minimal 8 karakter; saldo harus mengecualikannya dan transaksi tetap tampil saat filter Dibatalkan.
7. Login sebagai Bendahara. Buat transaksi baru, ubah transaksi yang dibuat oleh akun Bendahara tersebut, dan pastikan kontrol Batalkan tidak tersedia.
8. Login sebagai Editor; halaman harus menolak akses ke buku kas.
9. Pastikan transaksi tidak memiliki tombol hapus dan bukti terpasang tidak dapat diganti.

## Keamanan dan catatan
- Database RLS adalah batas keamanan utama; pembatasan tombol pada browser hanya UX.
- Tidak ada grant DELETE untuk tabel transaksi.
- Receipt bucket privat. Tidak ada policy UPDATE. Policy DELETE Storage hanya mengizinkan orphan (file belum tertaut ke transaksi) agar upload yang gagal tersimpan bisa dibersihkan.
- Bukti transaksi yang sudah terpasang diperlakukan immutable.
- Migration tidak membuat data transaksi contoh.
- Jalankan pemeriksaan dan pengujian sebelum branch digabungkan ke \`main\`.
