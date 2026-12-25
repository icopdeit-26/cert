# Kebutuhan bisnis, produk, dan sistem

## Tujuan

RTI Institute memerlukan satu sistem untuk mengelola pelatihan, menilai kelayakan, menerbitkan sertifikat, dan membuktikan keasliannya. Target pengurangan beban administratif adalah 60%, diukur terhadap baseline yang dicatat sebelum sistem dipakai.

**Baseline belum ada.** Sebelum go-live, catat selama satu bulan: jam kerja per kelas untuk pendaftaran, rekap absensi, pembuatan sertifikat, dan pengiriman. RTI CERT mengukur sisi sesudahnya melalui angka "Pengajuan sampai terbit" dan "Kelas ditutup sampai terbit" di beranda.

## Pengguna

Lima belas peran ditambah pemeriksa publik tanpa akun. Kewenangannya ada di [matriks peran](generated/peran-dan-izin.md).

## Kebutuhan fungsional

Empat puluh modul M01–M40 beserta status, lokasi, dan kekurangannya ada di [matriks keterlacakan](generated/matriks-keterlacakan.md).

## Alur bisnis

```mermaid
flowchart LR
  A[Katalog] --> B[Rencana dan kelas] --> C[Pendaftaran] --> D{Keputusan petugas}
  D -- ditolak --> C
  D -- dikonfirmasi --> E[Sesi dan absensi] --> F[Validasi kehadiran] --> G[Penilaian] --> H[Kelas ditutup]
  H --> I{Kelayakan} -- belum --> J[Alasan ditampilkan]
  I -- layak --> K[Maker mengajukan] --> L{Checker} --> M{Approver} --> N[Terbit: nomor, PDF, hash, QR]
  L -- ditolak --> K
  M -- ditolak --> K
  N --> O[Email dan portal] --> P[Verifikasi publik] --> Q[Pengingat dan perpanjangan] --> K
```

Setiap perpindahan status menyimpan pelaku, waktu, dan alasan bila ditolak atau dibatalkan, serta satu catatan audit dalam transaksi yang sama.

## Aturan bisnis utama

1. Sertifikat hanya terbit dari pengajuan yang disetujui tiga orang berbeda. Aturan ini dijaga aplikasi dan pemicu database.
2. Kelayakan dihitung dari aturan pada skema: kehadiran, nilai, keputusan asesor, evaluasi, pembayaran, prasyarat, dan kelengkapan data.
3. Nilai akhir memakai ujian akhir. Bila tidak ada, dipakai post-test. Untuk ujian daring dengan beberapa percobaan, dipakai nilai terbaik.
4. Sertifikat kompetensi dan sertifikat atas nama mitra wajib memiliki dasar kewenangan yang masih berlaku.
5. Koreksi nama dan perpanjangan menghasilkan sertifikat baru lewat persetujuan penuh. Sertifikat lama ditandai digantikan dan nomornya tidak dipakai ulang.
6. Sertifikat historis mempertahankan nomor lama dan memerlukan persetujuan pejabat yang bukan pengunggahnya.
7. Kehadiran dan nilai terkunci setelah kelas ditutup.

## Status sertifikat

| Status dalam mandat | Penerapan |
|---|---|
| Draft, Pending Approval, Approved | Status pengajuan: menunggu pemeriksaan, menunggu persetujuan, disetujui |
| Issued | Peristiwa pada riwayat sertifikat |
| Active, Expired, Suspended, Revoked, Superseded | Status sertifikat |
| Reissued | Peristiwa pada sertifikat baru, terhubung ke sertifikat yang digantikan |

## Kebutuhan nonfungsional

| Aspek | Target | Keadaan |
|---|---|---|
| Aksesibilitas | WCAG 2.2 AA | Pemeriksaan otomatis lulus pada semua halaman yang diuji; pemeriksaan manual belum dilakukan |
| Tampilan | Ponsel, tablet, laptop | Lulus pada lebar 375, 820, dan 1366 piksel |
| Bahasa | Indonesia, alternatif Inggris | Verifikasi publik dan sertifikat dwibahasa; bagian lain baru Bahasa Indonesia |
| Kinerja | p95 di bawah 1 detik untuk verifikasi | 285 ms pada 20 permintaan serentak di mesin lokal; belum diukur di Hostinger |
| Pemulihan | RPO 1 jam, RTO 4 jam (usulan) | Uji pemulihan lokal lulus; belum diuji di Neon |
