# Deployment ke Hostinger Business dan Neon

## Keadaan saat ini (25 Desember 2026)

| Bagian | Keadaan |
|---|---|
| Situs, DNS, SSL `cert.rtiinstitute.id` | Aktif di akun Hostinger yang sama dengan aplikasi RTI lain |
| Aplikasi | Dipasang dari arsip kode. Selama variabel wajib belum lengkap, seluruh halaman menampilkan "sedang disiapkan" (503) |
| Database | Proyek Neon `rti-cert`, Singapura, PostgreSQL 16, database `rticert`. Skema terpasang dan sidiknya sama dengan migrasi. Belum ada data |
| Akun runtime `rticert_app` | Dibuat tanpa kata sandi, jadi belum dapat dipakai masuk |

## 1. Database Neon

Buat database terpisah untuk staging dan produksi. Untuk lingkungan baru, jalankan sebagai pemilik database:

```sql
CREATE ROLE rticert_app LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
```

Lalu dari komputer operator, dengan `DIRECT_URL` berisi koneksi langsung milik pemilik: `npm ci && npm run db:migrate`. Skrip menolak berjalan bila akun aplikasi adalah pemilik skema atau dapat melewati RLS. Migrasi berikutnya di produksi memakai perintah yang sama.

Kata sandi `rticert_app` dibuat oleh pemilik proyek. Konsol Neon tidak dapat me-reset akun yang belum pernah punya kata sandi, jadi urutannya:

1. Di **SQL Editor** (database `rticert`), jalankan `ALTER ROLE rticert_app WITH PASSWORD '<sementara, minimal 12 karakter campuran>';`
2. Buka **Roles → rticert_app → Reset password** supaya nilai sementara diganti kata sandi acak.
3. Buka **Connect**, pilih akun `rticert_app` dan database `rticert`, lalu salin alamatnya langsung ke `DATABASE_URL` di hPanel.

Jangan membuat akun aplikasi lewat tombol "Add role" karena akun dari sana mewarisi hak yang melewati RLS.

Data referensi, peran, dan izin terisi sendiri saat aplikasi pertama kali menyala dengan konfigurasi lengkap. Katalog 2027 diimpor terpisah dan masuk sebagai draf:

```bash
npm run catalog:import -- <path>/master-catalog-2027.json            # pratinjau
npm run catalog:import -- <path>/master-catalog-2027.json --apply
```

**Jangan** memuat data sintetis di produksi.

### Batas paket gratis

Paket gratis Neon memberi 100 CU-jam per proyek per bulan, dan database berhenti sampai bulan berikutnya bila jatah habis. Database tidur setelah 5 menit tanpa kueri. Cron tiap menit membuatnya tidak pernah tidur dan memakai sekitar 180 CU-jam, jadi pakai jadwal 30 menit. Riwayat pemulihan paket ini hanya 6 jam; go-live membutuhkan paket berbayar atau pencadangan terjadwal.

## 2. Variabel lingkungan

Isi di hPanel pada situs `cert.rtiinstitute.id`. Pakai nilai berbeda untuk setiap rahasia dan setiap lingkungan.

| Variabel | Isi |
|---|---|
| `APP_URL` | `https://cert.rtiinstitute.id` |
| `DATABASE_URL` | Alamat koneksi dari Neon untuk akun `rticert_app`, database `rticert`, dengan pooling |
| `AUTH_SECRET`, `TOTP_ENCRYPTION_KEY`, `AUTH_RATE_LIMIT_SECRET`, `CRON_SECRET` | Masing-masing hasil `openssl rand -hex 32` yang berbeda |
| `ADMIN_EMAIL`, `ADMIN_NAME` | Penerima undangan Super Administrator pertama. Boleh dihapus setelah akun aktif |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | Akun pengirim email. Tanpa ini email ditahan, tidak hilang |
| `INTEGRATION_API_SECRET` | Opsional. Tanpa ini API integrasi tertutup |

Membuat empat rahasia sekaligus di PowerShell (Windows):

```powershell
1..4 | % { $b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); ($b | % { $_.ToString('x2') }) -join '' }
```

`DIRECT_URL` tidak boleh diisi di hPanel. Aplikasi menolak `DATABASE_URL` milik akun selain `rticert_app` dan selalu memeriksa sertifikat server. Mengganti `TOTP_ENCRYPTION_KEY` membuat semua MFA terdaftar tidak dapat dibaca.

`GET /api/ready` menyebut nama variabel yang belum benar, tanpa menampilkan nilainya.

Variabel penyimpanan objek dan kunci tanda tangan sertifikat pada mandat belum dipakai karena PDF disimpan di database dan sertifikat tidak ditandatangani secara elektronik.

## 3. Rilis berikutnya

Rilis dibangun dari `main` setelah PR ditinjau dan CI lulus: Next.js, Node 22, skrip build `build`, direktori hasil `.next`. Deploy otomatis tidak aktif; jangan menyalakannya sampai seluruh gerbang P0 lulus. Untuk memasang langsung dari GitHub, beri aplikasi Hostinger akses ke `icopdeit-26/cert` di hPanel.

Enam situs Node.js berbagi batas proses akun (120 menurut Hostinger). Saat semuanya diakses bersamaan pada 25 Desember 2026 terukur 78 thread, dan keenamnya tetap menjawab. Bila situs RTI lain mulai menjawab 503 setelah RTI CERT berjalan, hentikan RTI CERT lebih dulu.

## 4. DNS dan HTTPS

Subdomain dibuat bersama situsnya di hPanel. Jangan mengubah catatan `@`, `www`, `cams`, `trainlive`, MX, SPF, atau DKIM. Aktifkan SSL dan pengalihan HTTPS.

## 5. Cron

Email dan penerbitan dikerjakan sesaat setelah pemicunya. Cron menjadi cadangan untuk percobaan ulang, pengingat, dan sertifikat kedaluwarsa. Jalankan tiap 30 menit dari berkas di luar folder publik, dengan `APP_URL` dan `CRON_SECRET` dari berkas lingkungan berizin 600:

```bash
node /home/<akun>/rticert-cron/run-jobs.mjs
```

## 6. Verifikasi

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
