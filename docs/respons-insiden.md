# Prosedur respons insiden

| Tingkat | Contoh | Tanggapan awal (usulan) |
|---|---|---|
| Kritis | Data peserta terbuka, sertifikat terbit tanpa persetujuan, rantai audit rusak | 1 jam |
| Tinggi | Akun staf diambil alih, verifikasi publik tidak dapat dibuka | 4 jam |
| Sedang | Email tertahan, antrean gagal | 1 hari kerja |

1. **Catat:** waktu, pelapor, gejala, dan alamat halaman. Tunjuk satu koordinator.
2. **Batasi:** nonaktifkan akun terkait dan akhiri sesinya. Bila perlu, matikan situs dari hPanel. Tangguhkan sertifikat yang diragukan, jangan dihapus.
3. **Simpan bukti:** buat cabang Neon dari keadaan saat ini dan ekspor jejak audit sebelum memperbaiki apa pun.
4. **Ganti rahasia yang terpapar:** `AUTH_SECRET` mengakhiri semua sesi dan membatalkan kode pemulihan; `INTEGRATION_API_SECRET` memutus sistem lain sampai kuncinya diperbarui.
5. **Pulihkan:** perbaiki lewat branch dan pull request, jalankan seluruh pengujian, lalu deploy.
6. **Beri tahu:** UU Nomor 27 Tahun 2022 Pasal 46 mewajibkan pemberitahuan tertulis kepada subjek data dan lembaga paling lambat 3 x 24 jam bila terjadi kegagalan pelindungan data pribadi. Libatkan penasihat hukum RTI Institute.
7. **Tinjau:** dalam lima hari kerja, tulis penyebab, dampak, dan tindakan pencegahan.
