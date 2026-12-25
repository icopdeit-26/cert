# Matriks peran dan izin

<!-- Dibuat oleh npm run docs. Jangan diubah langsung. -->

| Peran | Cakupan | Tugas |
|---|---|---|
| Super Administrator | Staf | Mengelola pengguna, peran, dan pengaturan. Tidak memiliki hak persetujuan sertifikat. |
| Executive Management | Staf | Memantau kinerja melalui dasbor dan laporan. |
| Training Manager | Staf | Merencanakan program, jadwal, dan instruktur. |
| Training Administrator | Staf | Menjalankan administrasi kelas dan mengajukan sertifikat sebagai maker. |
| Program Coordinator | Staf | Mengoordinasikan pelaksanaan kelas. |
| Registration Officer | Staf | Memproses pendaftaran dan data peserta. |
| Instructor | Kelas yang ditugaskan | Mengelola kelas yang ditugaskan. |
| Facilitator | Kelas yang ditugaskan | Membantu pelaksanaan dan absensi kelas yang ditugaskan. |
| Assessor | Kelas yang ditugaskan | Memutuskan kompetensi peserta pada kelas yang ditugaskan. |
| Certification Officer | Staf | Memeriksa pengajuan dan menjalankan penerbitan. |
| Certification Approver | Staf | Pejabat berwenang yang menyetujui, menangguhkan, dan mencabut sertifikat. |
| Quality Assurance | Staf | Memeriksa mutu pelatihan, sertifikasi, dan rilis. |
| Finance Officer | Staf | Mengelola referensi invoice dan status pembayaran. |
| Corporate Client Administrator | Perusahaannya sendiri | Mengelola peserta dari perusahaannya sendiri. |
| Participant | Datanya sendiri | Mengakses pelatihan dan sertifikat miliknya sendiri. |

Pengunjung publik hanya dapat membaca kelas publik yang terbuka dan memverifikasi satu sertifikat per token.

| Izin | Super Administrator | Executive Management | Training Manager | Training Administrator | Program Coordinator | Registration Officer | Instructor | Facilitator | Assessor | Certification Officer | Certification Approver | Quality Assurance | Finance Officer |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Melihat data induk | Ya | Ya | Ya | Ya | Ya |  |  |  |  |  |  | Ya |  |
| Mengelola data induk dan referensi | Ya |  | Ya |  |  |  |  |  |  |  |  |  |  |
| Melihat pelanggan korporasi | Ya | Ya | Ya | Ya | Ya | Ya |  |  |  |  |  | Ya | Ya |
| Mengelola pelanggan korporasi | Ya |  | Ya | Ya |  |  |  |  |  |  |  |  |  |
| Melihat data peserta | Ya | Ya | Ya | Ya | Ya | Ya |  |  |  | Ya | Ya | Ya |  |
| Mengelola data peserta | Ya |  | Ya | Ya |  | Ya |  |  |  |  |  |  |  |
| Mengunggah impor data |  |  |  | Ya |  | Ya |  |  |  |  |  |  |  |
| Menyetujui impor data |  |  |  |  |  |  |  |  |  |  | Ya |  |  |
| Melihat instruktur dan asesor | Ya | Ya | Ya | Ya | Ya |  |  |  |  |  |  | Ya | Ya |
| Mengelola instruktur dan asesor | Ya |  | Ya |  |  |  |  |  |  |  |  |  |  |
| Melihat honorarium |  |  | Ya |  |  |  |  |  |  |  |  |  | Ya |
| Melihat katalog pelatihan | Ya | Ya | Ya | Ya | Ya | Ya |  |  |  | Ya | Ya | Ya |  |
| Mengelola katalog, silabus, dan kompetensi | Ya |  | Ya |  |  |  |  |  |  |  |  |  |  |
| Melihat rencana pelatihan | Ya | Ya | Ya | Ya | Ya |  |  |  |  |  |  | Ya |  |
| Mengelola rencana pelatihan | Ya |  | Ya |  |  |  |  |  |  |  |  |  |  |
| Melihat jadwal dan kelas | Ya | Ya | Ya | Ya | Ya | Ya | Ya | Ya | Ya | Ya | Ya | Ya | Ya |
| Mengelola jadwal dan kelas | Ya |  | Ya | Ya | Ya |  |  |  |  |  |  |  |  |
| Melihat pendaftaran | Ya | Ya | Ya | Ya | Ya | Ya | Ya | Ya | Ya | Ya | Ya | Ya | Ya |
| Mendaftarkan peserta | Ya |  | Ya | Ya | Ya | Ya |  |  |  |  |  |  |  |
| Memutuskan pendaftaran |  |  | Ya | Ya |  | Ya |  |  |  |  |  |  |  |
| Mencatat dan memvalidasi kehadiran |  |  | Ya | Ya | Ya |  | Ya | Ya |  |  |  |  |  |
| Mengelola materi pelatihan |  |  | Ya | Ya | Ya |  |  |  |  |  |  |  |  |
| Melihat hasil asesmen | Ya | Ya | Ya | Ya | Ya |  | Ya |  | Ya | Ya | Ya | Ya |  |
| Mengelola soal, ujian, dan nilai |  |  | Ya | Ya |  |  | Ya |  |  |  |  |  |  |
| Memutuskan kompeten atau belum kompeten |  |  |  |  |  |  |  |  | Ya |  |  |  |  |
| Melihat evaluasi pelatihan | Ya | Ya | Ya | Ya | Ya |  |  |  |  |  |  | Ya |  |
| Mengelola skema dan aturan kelayakan |  |  | Ya |  |  |  |  |  |  | Ya |  |  |  |
| Merancang template sertifikat |  |  |  |  |  |  |  |  |  | Ya |  |  |  |
| Menerbitkan versi template |  |  |  |  |  |  |  |  |  |  | Ya |  |  |
| Mengajukan sertifikat (maker) |  |  |  | Ya |  |  |  |  |  |  |  |  |  |
| Memeriksa pengajuan (checker) |  |  |  |  |  |  |  |  |  | Ya |  | Ya |  |
| Menyetujui pengajuan (approver) |  |  |  |  |  |  |  |  |  |  | Ya |  |  |
| Menjalankan penerbitan setelah persetujuan |  |  |  |  |  |  |  |  |  | Ya |  |  |  |
| Melihat sertifikat | Ya | Ya | Ya | Ya |  |  |  |  |  | Ya | Ya | Ya |  |
| Menangguhkan, memulihkan, dan mencabut sertifikat |  |  |  |  |  |  |  |  |  |  | Ya |  |  |
| Melihat tiket layanan | Ya | Ya | Ya | Ya | Ya | Ya |  |  |  | Ya |  | Ya |  |
| Menangani tiket layanan | Ya |  | Ya | Ya | Ya | Ya |  |  |  | Ya |  |  |  |
| Mengelola notifikasi | Ya |  |  | Ya |  |  |  |  |  |  |  |  |  |
| Melihat referensi komersial |  | Ya |  |  |  |  |  |  |  |  |  |  | Ya |
| Mengelola referensi komersial |  |  |  |  |  |  |  |  |  |  |  |  | Ya |
| Melihat dasbor dan laporan | Ya | Ya | Ya | Ya | Ya |  |  |  |  | Ya | Ya | Ya | Ya |
| Mengelola UAT dan gerbang rilis | Ya |  |  |  |  |  |  |  |  |  |  | Ya |  |
| Menangani permintaan privasi | Ya |  |  |  |  |  |  |  |  |  |  | Ya |  |
| Mengelola integrasi | Ya |  |  |  |  |  |  |  |  |  |  |  |  |
| Mengelola pengguna dan peran | Ya |  |  |  |  |  |  |  |  |  |  |  |  |
| Melihat jejak audit dan peristiwa keamanan | Ya | Ya |  |  |  |  |  |  |  |  |  | Ya |  |
| Mengubah pengaturan sistem | Ya |  |  |  |  |  |  |  |  |  |  |  |  |
