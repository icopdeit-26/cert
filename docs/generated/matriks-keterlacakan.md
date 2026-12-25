# Matriks keterlacakan kebutuhan

<!-- Dibuat oleh npm run docs. Jangan diubah langsung. -->

23 modul berfungsi sesuai mandat dan 17 modul berfungsi sebagian. Dari 254 skenario UAT, 122 sudah lulus lewat pengujian otomatis dan 132 belum diuji.

| Modul | Nama | Status | Lokasi | Skenario lulus otomatis | Yang belum ada |
|---|---|---|---|---|---|
| M01 | Organization Management | Berfungsi | `/app/data/organizations`, `/app/data/units` | 1 dari 5 | – |
| M02 | Corporate Client Management | Berfungsi | `/app/data/clients`, `/app/data/contacts` | 1 dari 6 | – |
| M03 | Participant Master Data | Sebagian | `/app/data/participants`, `/app/peserta` | 2 dari 7 | Deteksi duplikat baru berdasarkan email, belum kemiripan nama |
| M04 | Instructor & Expert Management | Berfungsi | `/app/data/instructors`, `/app/data/availability` | 2 dari 6 | – |
| M05 | Assessor Management | Sebagian | `/app/data/assessors` | 0 dari 4 | Evaluasi kinerja asesor |
| M06 | Training Catalog Management | Berfungsi | `/app/data/programs`, `/app/data/syllabuses` | 1 dari 6 | – |
| M07 | Competency Framework | Sebagian | `/app/data/frameworks`, `/app/data/competencies` | 2 dari 4 | Learning pathway lintas program |
| M08 | Master Reference & Configuration | Berfungsi | `/app/data/references`, `/app/pengaturan` | 1 dari 5 | – |
| M09 | Training Planning | Sebagian | `/app/data/plans` | 1 dari 4 | Perbandingan target dan realisasi |
| M10 | Training Schedule & Calendar | Sebagian | `/app/kalender`, `/api/kalender` | 5 dari 7 | Tampilan harian, mingguan, dan tahunan |
| M11 | Batch & Class Management | Berfungsi | `/app/data/batches`, `/app/kelas` | 1 dari 7 | – |
| M12 | Participant Registration | Sebagian | `/app/kelas`, `/portal/pelatihan`, `/korporat/pelatihan` | 5 dari 7 | Impor pendaftaran langsung ke kelas oleh staf |
| M13 | Enrollment & Approval | Berfungsi | `/app/kelas?bagian=peserta` | 3 dari 6 | – |
| M14 | Venue & Resource Management | Berfungsi | `/app/data/venues` | 2 dari 4 | – |
| M15 | Attendance Management | Berfungsi | `/app/kelas?bagian=kehadiran`, `/absen` | 6 dari 8 | – |
| M16 | Training Material Management | Sebagian | `/app/data/materials` | 0 dari 5 | Riwayat versi berkas otomatis |
| M17 | Training Execution Management | Sebagian | `/app/kelas` | 3 dari 5 | Unggah dokumentasi kegiatan dan cetak berita acara |
| M18 | Training Evaluation | Berfungsi | `/portal/pelatihan`, `/app/kelas?bagian=evaluasi` | 3 dari 6 | – |
| M19 | Assessment Management | Berfungsi | `/app/kelas?bagian=nilai`, `/app/data/assessment-templates` | 3 dari 5 | – |
| M20 | Question Bank | Berfungsi | `/app/data/question-banks`, `/app/data/questions` | 2 dari 5 | – |
| M21 | Examination Management | Sebagian | `/app/data/exams`, `/portal/ujian`, `/app/ujian` | 6 dari 8 | Pemantauan peserta selama ujian berlangsung |
| M22 | Competency Assessment | Berfungsi | `/app/kelas?bagian=kompetensi` | 0 dari 5 | – |
| M23 | Certification Scheme Management | Berfungsi | `/app/data/schemes`, `/app/data/rules` | 1 dari 5 | – |
| M24 | Certification Eligibility Engine | Sebagian | `src/lib/certification.ts` | 3 dari 7 | Aturan penyelesaian tugas dan unggah dokumen syarat |
| M25 | Certification Approval Workflow | Berfungsi | `/app/sertifikasi` | 8 dari 8 | – |
| M26 | Certificate Template Designer | Berfungsi | `/app/template` | 1 dari 7 | – |
| M27 | Digital Certificate Issuance | Berfungsi | `/app/sertifikasi?tahap=approved` | 6 dari 9 | – |
| M28 | Certificate Verification | Berfungsi | `/verify`, `/api/v1/certificates` | 7 dari 9 | – |
| M29 | Certificate Lifecycle Management | Berfungsi | `/app/sertifikat` | 7 dari 7 | – |
| M30 | Renewal & Recertification | Berfungsi | `/portal/sertifikat`, `/app/sertifikat` | 0 dari 6 | – |
| M31 | Participant Self-Service Portal | Berfungsi | `/portal` | 5 dari 8 | – |
| M32 | Digital Learning Passport | Sebagian | `/portal/paspor` | 1 dari 4 | Learning pathway |
| M33 | Corporate Client Portal | Berfungsi | `/korporat` | 3 dari 8 | – |
| M34 | Communication & Notification Center | Sebagian | `/app/antrean`, `/app/data/notification-templates` | 4 dari 6 | WhatsApp |
| M35 | Helpdesk & Service Request | Sebagian | `/app/tiket`, `/portal/layanan` | 1 dari 5 | Eskalasi otomatis |
| M36 | Commercial Administration | Berfungsi | `/app/data/commercial` | 1 dari 4 | – |
| M37 | Dashboard & Business Intelligence | Sebagian | `/app`, `/portal`, `/korporat` | 2 dari 6 | Dasbor khusus mutu dan instruktur |
| M38 | Reporting & Document Management | Sebagian | `/app/laporan` | 3 dari 5 | Laporan PDF, laporan terjadwal, dan penghapusan otomatis sesuai retensi |
| M39 | Integration Management | Sebagian | `/api/v1`, `/app/data/integrations` | 5 dari 7 | Sisi pengirim TrainLive dan CAMSRTI, penarikan data RTICORE, dan SSO |
| M40 | System Administration, Security & Audit | Sebagian | `/app/pengguna`, `/app/audit`, `/app/akun` | 14 dari 18 | Pencatatan insiden dan penghapusan otomatis sesuai retensi |
