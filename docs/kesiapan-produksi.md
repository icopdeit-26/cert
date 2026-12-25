# Laporan kesiapan produksi

Tanggal: 25 Desember 2026. Penilai: pembuat sistem, jadi laporan ini **bukan tinjauan independen**.

**Kesimpulan: belum layak go-live.** Alur inti berfungsi dan lulus uji di komputer lokal dan CI dengan data rekaan. Aplikasi sudah terpasang di `cert.rtiinstitute.id` dalam keadaan tertutup ("sedang disiapkan"). Alur bisnis belum pernah dijalankan di sana, SMTP belum tersambung, dan sistem belum ditinjau pihak lain.

## Hambatan P0

| No | Hambatan | Yang dapat menyelesaikan |
|---|---|---|
| 1 | Kata sandi akun database dan variabel lingkungan belum diisi di hPanel | Pemilik akun Neon dan Hostinger |
| 2 | SMTP belum diatur dan pengiriman ke kotak masuk asli belum diuji | Pengelola email |
| 3 | PR rilis inti belum ditinjau orang lain, dan `main` belum dilindungi | Peninjau yang ditunjuk, pemilik akun GitHub |
| 4 | Uji alur lengkap di lingkungan staging, termasuk QR dari hasil cetak, belum dilakukan | Tim proyek setelah nomor 1 dan 2 |
| 5 | Pencadangan dan pemulihan Neon belum diuji. Paket gratis hanya menyimpan riwayat 6 jam | Operator database |
| 6 | Aplikasi Node.js keenam memperkecil sisa batas proses hosting. Saat keenam situs diakses bersamaan terukur 78 thread dari batas 120; keadaan ramai belum diukur | Pemilik akun Hostinger |
| 7 | Tinjauan keamanan independen belum dilakukan | Peninjau yang ditunjuk |
| 8 | UAT oleh pengguna dan penerimaan pemilik bisnis belum ada | RTI Institute |

## Bukti yang sudah ada

| Pemeriksaan | Hasil |
|---|---|
| TypeScript strict, ESLint, `npm audit` | Bersih, 0 kerentanan pada tanggal laporan |
| Uji unit dan integrasi di PostgreSQL 16 dengan akun tanpa hak istimewa | 54 lulus |
| Uji ujung ke ujung di Chrome | 20 lulus, termasuk pencabutan yang langsung terlihat publik |
| Tampilan 375, 820, dan 1366 piksel serta aksesibilitas otomatis | Lulus pada halaman yang diuji |
| QR pada PDF | Terbaca oleh pembaca QR dan mengarah ke halaman yang benar |
| Penerbitan serentak | 12 permintaan untuk 6 pengajuan menghasilkan 6 sertifikat; 40 permintaan nomor serentak menghasilkan 40 nomor unik |
| Uji pemulihan lokal | Lulus: jumlah baris, rantai audit, dan hash PDF sama |
| Beban halaman verifikasi, lokal | 600 permintaan, 20 serentak, 0 gagal, p95 285 ms |
| CI di GitHub | Lulus untuk commit yang dipasang, termasuk uji pemulihan dan pemindaian rahasia |
| Skema di Neon | Sidik kolom, batasan, indeks, kebijakan, fungsi, trigger, dan hak sama dengan migrasi |
| UAT | 122 dari 254 skenario lulus otomatis, 132 belum diuji |

Pengujian menemukan dan memperbaiki empat cacat selama pengembangan: kode pemulihan MFA yang tidak sempat terlihat, kolom laporan yang saling menimpa, kombinasi peran Super Administrator dan Quality Assurance yang lolos pemisahan tugas, serta aturan kata sandi yang keliru pada email dengan nama pendek.

## Skor

Skor menilai keadaan saat ini, bukan ramalan setelah hambatan selesai.

| Aspek | Bobot | Capaian | Nilai | Alasan |
|---|---|---|---|---|
| Kelengkapan fungsi | 25 | 83% | 20,8 | 23 modul berfungsi, 17 sebagian (dihitung 60%) |
| Efektivitas alur bisnis | 15 | 75% | 11,3 | Alur utama lulus; perpanjangan, banding, dan email asli belum diuji ujung ke ujung |
| Keamanan dan privasi | 20 | 70% | 14,0 | Kontrol diuji; belum ada tinjauan independen, uji penetrasi, dan pemindai berkas |
| Integritas data | 10 | 85% | 8,5 | Dijaga database dan diuji; skema sudah terpasang di Neon, alurnya belum diuji di sana |
| UI/UX dan aksesibilitas | 10 | 80% | 8,0 | Belum diuji manual dengan pembaca layar dan perangkat asli; antarmuka utama hanya Bahasa Indonesia |
| Kesiapan integrasi | 5 | 40% | 2,0 | Kontrak penerima siap; sistem pengirim belum ada |
| Kinerja dan keandalan | 5 | 40% | 2,0 | Hanya diukur di mesin lokal |
| Deployment dan operasional | 5 | 20% | 1,0 | Aplikasi terpasang tetapi masih tertutup; cron, pemantauan, dan rollback belum dijalankan. Nilai belum dinaikkan |
| Dokumentasi dan tata kelola | 5 | 70% | 3,5 | Dokumen lengkap; perlindungan branch dan peninjau belum aktif |
| **Total** | **100** | | **71,1** | Di bawah target 95 dan masih ada P0 |

## Prioritas berikutnya

- **P0:** delapan hambatan di atas.
- **P1:** pengirim data dari TrainLive, penghentian penerbitan sertifikat di TrainLive dan CAMSRTI, deteksi duplikat berdasarkan kemiripan nama, laporan PDF, serta penghapusan otomatis sesuai retensi.
- **P2:** impor pendaftaran ke kelas, learning pathway, tampilan kalender lain, laporan terjadwal, eskalasi tiket, dan antarmuka Bahasa Inggris.
- **P3:** WhatsApp, SSO, gateway pembayaran, dan dasbor khusus mutu.
