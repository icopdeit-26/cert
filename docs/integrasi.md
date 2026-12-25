# Integrasi

Spesifikasi mesin tersedia di `/api/v1/openapi.json`. Tidak ada koneksi langsung antardatabase.

## Status

| Sistem | Yang tersedia di RTI CERT | Yang masih diperlukan |
|---|---|---|
| rtiinstitute.id | `GET /api/v1/classes`, halaman daftar, masuk, dan verifikasi | Tautan dan pemanggilan API dari situs utama |
| TrainLive | `POST /api/v1/integrations/trainlive/results` | Pengirim di TrainLive |
| CAMSRTI | `POST /api/v1/integrations/camsrti/results` | Pengirim di CAMSRTI |
| RTICORE | Kolom referensi pelanggan dan invoice | Kontrak API baca dari RTICORE |
| SSO | Belum dibangun | Penyedia OIDC yang disepakati |
| WhatsApp, gateway pembayaran | Belum dibangun | Keputusan, akun penyedia, dan persetujuan |

## Mengirim hasil belajar

Kunci setiap sistem diturunkan dari `INTEGRATION_API_SECRET`:

```bash
printf 'integration:trainlive' | openssl dgst -sha256 -mac HMAC -macopt hexkey:$INTEGRATION_API_SECRET
```

Header wajib:

- `X-RTI-Timestamp`: detik Unix, berlaku 5 menit.
- `X-RTI-Signature`: `sha256=` diikuti HMAC-SHA256 dari `<timestamp>.<isi permintaan>`.
- `Idempotency-Key`: 8–120 karakter. Gunakan kunci yang sama saat mengirim ulang.

```json
{ "batchNo": "CYB-101/2026/01", "participants": [ { "email": "peserta@example.com", "attendance": [ { "session": 1, "status": "present" } ], "scores": [ { "kind": "post", "score": 91 } ] } ] }
```

Peserta dicocokkan lewat email pada kelas yang sama. Sesi yang sudah divalidasi tidak ditimpa. Baris yang ditolak dikembalikan dalam `rejected`. Kirim ulang hanya untuk galat 429 dan 5xx.

Integrasi tertutup sampai diaktifkan di **Tata kelola > Integrasi**.
