# SOP pencadangan dan pemulihan

Usulan target: kehilangan data maksimal 1 jam (RPO) dan pemulihan maksimal 4 jam (RTO). Perlu disahkan RTI Institute dan disesuaikan dengan masa simpan riwayat pada paket Neon.

## Rutin

1. Neon menyimpan riwayat untuk pemulihan ke titik waktu tertentu.
2. Setiap hari, operator membuat `pg_dump` terenkripsi ke penyimpanan di luar Neon dan Hostinger.
3. Setiap bulan, jalankan uji pemulihan ke database kosong yang terisolasi:

```bash
SOURCE_URL='<koneksi pemilik>' RESTORE_URL='<database kosong>' scripts/restore-drill.sh
```

Skrip membandingkan jumlah baris semua tabel, rantai audit, dan hash setiap PDF. Catat hasilnya di **Tata kelola > Pencadangan dan pemulihan**.

4. Simpan `TOTP_ENCRYPTION_KEY` terpisah dari cadangan database. Tanpa kunci ini semua pengguna harus mendaftarkan MFA ulang.

## Setelah pemulihan

1. Buat ulang hak akun aplikasi dengan `npm run db:migrate`.
2. Akhiri semua sesi dan token yang tersimpan di cadangan.
3. Bandingkan sertifikat yang terbit sejak waktu cadangan dengan email terkirim. Nomor yang sudah beredar tidak boleh terpakai ulang: naikkan `certificate_sequences` melewati nomor terakhir yang diketahui sebelum menerbitkan lagi.
4. Terapkan ulang pencabutan, penangguhan, dan permintaan privasi yang terjadi setelah waktu cadangan.

Uji terakhir: 25 Desember 2026, database lokal berisi data sintetis, lulus. Belum pernah diuji dengan Neon.
