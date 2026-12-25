# Arsitektur RTI CERT

## Gambaran

Satu aplikasi Next.js 16 (App Router, TypeScript strict) dengan lapisan layanan di `src/lib`, PostgreSQL 16 lewat Drizzle ORM, dan antrean pekerjaan di database.

```mermaid
flowchart TB
  U[Peramban] --> P[proxy.ts: CSP dan header] --> R[Halaman dan server action]
  X[TrainLive, CAMSRTI, rtiinstitute.id] --> V[API v1] --> S
  R --> S[Layanan: training, certification, exams, imports]
  C[Cron hPanel] --> J[/api/internal/jobs/] --> S
  S --> T[(Transaksi dengan identitas pengguna)] --> D[(PostgreSQL: RLS, pemicu, audit)]
  J --> M[SMTP RTI Institute]
```

## Keputusan

| Keputusan | Alasan |
|---|---|
| Drizzle, bukan Prisma | Setiap transaksi harus membawa identitas untuk Row Level Security. Drizzle memudahkan ini, tidak memerlukan mesin biner, dan sudah dipakai CAMSRTI. |
| Antrean di PostgreSQL | Hostinger Business tidak mendukung proses latar yang berjalan terus. Antrean dikerjakan sesaat setelah pemicunya, dan cron tiap 30 menit menjadi cadangan. |
| PDF disimpan di database | Paket hosting tidak memiliki penyimpanan objek privat. Satu PDF sekitar 60 KB, jadi 10.000 sertifikat memerlukan sekitar 600 MB. Tinjau pemindahan ke penyimpanan objek pada volume itu. |
| scrypt bawaan Node | Setara rekomendasi OWASP tanpa modul biner yang berisiko gagal di hosting bersama. |
| Token verifikasi disimpan apa adanya | Token tercetak pada sertifikat dan harus dapat dibagikan ulang. Tabelnya tertutup RLS dan publik hanya dapat memanggil satu fungsi per token. |
| Pembaca Excel sendiri | `exceljs` memiliki kerentanan High yang belum diperbaiki saat pengembangan. |

## Sumber data utama

| Data | Pemilik |
|---|---|
| Penerbitan, status, verifikasi, dan riwayat pelatihan terpadu | RTI CERT |
| Kehadiran dan kuis kelas langsung | TrainLive, lalu dikirim ke RTI CERT |
| Program akademik cybersecurity | CAMSRTI, lalu dikirim ke RTI CERT |
| Pelanggan, kontrak, invoice, pembayaran, jurnal | RTICORE; RTI CERT hanya menyimpan referensi |
| Pemasaran, SEO, dan harga publik | rtiinstitute.id |

TrainLive dan CAMSRTI sudah menerbitkan sertifikat sendiri. Sebelum go-live, RTI Institute perlu menetapkan tanggal penghentian penerbitan di kedua sistem dan mengimpor sertifikat lamanya.

## Keamanan

- **Identitas:** scrypt, MFA TOTP wajib bagi staf, pengajar, dan administrator korporasi, kode pemulihan sekali pakai, serta penolakan kode TOTP yang dipakai ulang. Sesi disimpan sebagai HMAC, berakhir setelah 2 jam tidak aktif atau 12 jam.
- **Otorisasi:** izin diperiksa di setiap aksi server, lalu Row Level Security membatasi baris. Koneksi tanpa identitas tidak melihat data apa pun.
- **Pemisahan tugas:** kombinasi peran yang bertentangan ditolak. Pemicu database memastikan pengaju, pemeriksa, dan penyetuju berbeda serta sama dengan pelaku transaksi. Super Administrator tidak memiliki hak persetujuan.
- **Integritas:** isi sertifikat, dokumen, peristiwa, dan keputusan tidak dapat diubah akun aplikasi. Hash PDF diperiksa setiap kali diunduh.
- **Audit:** setiap catatan memuat hash catatan sebelumnya. Halaman audit memeriksa seluruh rantai.
- **Web:** CSP dengan nonce tanpa `unsafe-inline`, cookie `__Host-`, pemeriksaan asal pada server action, pembatasan laju di database, dan pemeriksaan jenis berkas dari isinya.
- **Privasi:** halaman verifikasi hanya menampilkan data minimum. Pencarian nomor wajib disertai nama. Alamat IP disimpan sebagai HMAC.

Batas yang perlu diketahui:

- Pemegang akun pemilik skema dapat mematikan pemicu dan menulis ulang seluruh rantai audit. Simpan akun itu di luar server dan ekspor hash terakhir secara berkala ke tempat terpisah.
- RLS mengandalkan identitas yang dikirim aplikasi. RLS melindungi dari kesalahan kueri, bukan dari pengambilalihan penuh proses aplikasi.
- Berkas unggahan diperiksa jenisnya, tetapi belum dipindai antivirus.
- QR Code dan hash bukan tanda tangan elektronik tersertifikasi.

## Sistem desain

Mengikuti rtiinstitute.id: navy `#0B1F3A`, royal `#1B4B8A`, dan jingga logo `#F59A0B`. Fraunces untuk judul, Plus Jakarta Sans untuk isi. Panel memakai lengkung asimetris, status memakai heksagon. Tabel berubah menjadi blok berlabel mengikuti lebar wadahnya. Target sentuh minimal 44 piksel pada perangkat sentuh. Komponen ada di `src/components/ui.tsx` dan gaya di `src/app/globals.css`.
