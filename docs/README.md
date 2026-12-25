# Dokumen RTI CERT

| No | Dokumen dalam mandat | Lokasi |
|---|---|---|
| 1–3 | BRD, PRD, dan SRS | [kebutuhan.md](kebutuhan.md) |
| 4 | Arsitektur enterprise | [arsitektur.md](arsitektur.md) |
| 5–6 | ERD dan kamus data | [generated/basis-data.md](generated/basis-data.md) |
| 7 | Sistem desain | [arsitektur.md](arsitektur.md#sistem-desain) |
| 8 | Matriks peran dan izin | [generated/peran-dan-izin.md](generated/peran-dan-izin.md) |
| 9 | Alur bisnis | [kebutuhan.md](kebutuhan.md#alur-bisnis) |
| 10–11 | API dan spesifikasi integrasi | [integrasi.md](integrasi.md) dan `/api/v1/openapi.json` |
| 12 | Arsitektur keamanan | [arsitektur.md](arsitektur.md#keamanan) |
| 13–14 | Kode sumber dan migrasi | `src/`, `drizzle/` |
| 15–16 | Data sintetis dan pengujian otomatis | `scripts/synthetic.ts`, `tests/` |
| 17 | Matriks keterlacakan | [generated/matriks-keterlacakan.md](generated/matriks-keterlacakan.md) |
| 18 | Buku kerja UAT | [uat/UAT-RTI-CERT.xlsx](uat/UAT-RTI-CERT.xlsx) |
| 19 | Panduan deployment | [deployment.md](deployment.md) |
| 20 | Panduan administrator | [panduan-administrator.md](panduan-administrator.md) |
| 21 | Panduan peserta | [panduan-peserta.md](panduan-peserta.md) |
| 22 | SOP pengelolaan sertifikat | [sop-sertifikat.md](sop-sertifikat.md) |
| 23 | SOP pencadangan dan pemulihan | [sop-pencadangan.md](sop-pencadangan.md) |
| 24 | Prosedur respons insiden | [respons-insiden.md](respons-insiden.md) |
| 25 | Laporan kesiapan produksi | [kesiapan-produksi.md](kesiapan-produksi.md) |
| 26 | Serah terima operasional | [serah-terima.md](serah-terima.md) |

Dokumen dalam `generated/` dan buku kerja UAT dibuat dari kode dengan `npm run docs`.
