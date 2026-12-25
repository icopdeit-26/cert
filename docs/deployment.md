# Deployment ke Hostinger Business dan Neon

## Syarat sebelum mulai

1. **Slot Node.js.** Akun hosting sudah memakai 5 situs Node.js, sama dengan batas paket Business/Unlimited. Pilih salah satu: naik ke paket Cloud, memindahkan satu aplikasi, atau menghentikan situs yang tidak dipakai.
2. **Kapasitas proses.** Semua situs berbagi batas proses akun. Ukur pemakaian setelah RTI CERT berjalan karena kelebihan proses menimbulkan galat 503.
3. Persetujuan pemilik untuk pembuatan situs, DNS, database, dan SMTP.

## 1. Database Neon

Buat database terpisah untuk staging dan produksi. Jalankan sebagai pemilik database:

```sql
CREATE ROLE rticert_app LOGIN PASSWORD '<acak>' NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
```

Dari komputer operator, dengan `DIRECT_URL` berisi koneksi langsung milik pemilik:

```bash
npm ci
npm run db:migrate
npm run db:seed:reference
npm run catalog:import -- <path>/master-catalog-2027.json            # pratinjau
npm run catalog:import -- <path>/master-catalog-2027.json --apply    # disimpan sebagai draf
ADMIN_EMAIL=... ADMIN_NAME="..." npm run admin:provision
```

Skrip migrasi menolak berjalan bila akun aplikasi adalah pemilik skema atau dapat melewati RLS. **Jangan** memuat data sintetis di produksi.

## 2. Situs dan variabel

Buat situs Node.js `cert.rtiinstitute.id` di hPanel: Next.js, Node 22 atau 24, skrip build `build`, sumber GitHub `icopdeit-26/cert` cabang `main`. Matikan deploy otomatis sampai seluruh gerbang P0 lulus.

Isi variabel sesuai `.env.example`, kecuali `DIRECT_URL`. `DATABASE_URL` memakai akun `rticert_app` dan `sslmode=verify-full`. Setiap rahasia dibuat terpisah dengan `openssl rand -hex 32` dan berbeda antara staging dan produksi. Mengganti `TOTP_ENCRYPTION_KEY` membuat semua MFA terdaftar tidak dapat dibaca.

Variabel penyimpanan objek dan kunci tanda tangan sertifikat pada mandat belum dipakai karena PDF disimpan di database dan sertifikat tidak ditandatangani secara elektronik.

## 3. DNS dan HTTPS

Subdomain dibuat bersama situsnya di hPanel. Jangan mengubah catatan `@`, `www`, `cams`, `trainlive`, MX, SPF, atau DKIM. Aktifkan SSL dan pengalihan HTTPS.

## 4. Cron

Jalankan setiap menit dari berkas di luar folder publik, dengan `APP_URL` dan `CRON_SECRET` dari berkas lingkungan berizin 600:

```bash
node /home/<akun>/rticert-cron/run-jobs.mjs
```

## 5. Verifikasi

1. `GET /api/ready` menjawab `ready` dan semua pemeriksaan bernilai benar.
2. Masuk sebagai Super Administrator, daftarkan MFA, simpan kode pemulihan.
3. Kirim satu email uji ke alamat di luar domain RTI Institute.
4. Jalankan alur lengkap di staging dengan data rekaan, termasuk memindai QR dari hasil cetak.
5. Pastikan `TRUSTED_IP_HEADER` berisi IP klien sebenarnya: pembatasan laju tidak boleh mengunci semua pengguna sekaligus.

## Rollback

1. Matikan cron dan deploy otomatis.
2. Terapkan ulang rilis terakhir yang baik dari riwayat deployment hPanel.
3. Migrasi hanya menambah. Jangan membatalkan skema di produksi. Bila data rusak, pulihkan ke cabang Neon baru mengikuti [SOP pencadangan](sop-pencadangan.md), periksa, lalu alihkan `DATABASE_URL`.
4. Periksa `/api/ready`, satu verifikasi sertifikat, dan rantai audit sebelum menyalakan cron.
