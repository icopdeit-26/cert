# RTI CERT

Integrated Training & Certification Management System untuk RTI Institute (PT Riset Teknologi Indonesia). Target domain: https://cert.rtiinstitute.id

**Status: belum siap produksi.** Alur inti dari katalog sampai verifikasi publik sudah berfungsi dan lulus uji otomatis di lingkungan lokal. Rincian dan hambatannya ada di [docs/kesiapan-produksi.md](docs/kesiapan-produksi.md).

## Menjalankan secara lokal

Memerlukan Node.js 22.12 atau lebih baru dan PostgreSQL 16.

```bash
npm ci
psql -c "create role rticert_owner login password 'local'" -c "create role rticert_app login password 'local'" -c "create database rticert owner rticert_owner"
cp .env.example .env            # isi DATABASE_URL, DIRECT_URL, dan lima rahasia
npm run db:migrate
npm run db:seed:synthetic       # data rekaan, ditolak bila database bukan lokal
npm run dev
```

Seluruh akun uji memakai alamat `<peran>@uji.example.invalid`, misalnya `maker`, `checker`, `approver`, `manajer`, `superadmin`, `peserta1`, dan `korporat-a`. Kata sandinya dicetak saat data dimuat.

## Pemeriksaan

```bash
npm run security:deps && npm run typecheck && npm run lint
npm test                        # membuat ulang database rticert_test
npm run build && npm run test:e2e   # memerlukan database yang baru diisi data sintetis
```

## Dokumen

Daftar lengkap ada di [docs/README.md](docs/README.md). Mulai dari [arsitektur](docs/arsitektur.md), [deployment](docs/deployment.md), dan [panduan administrator](docs/panduan-administrator.md).
