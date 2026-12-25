import "server-only";
import { sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { integrationConfigs, notificationTemplates, organizations, permissions, releaseGates, rolePermissions, roles, systemSettings } from "@/db/schema";
import { PERMISSIONS, ROLES } from "./rbac";
import { SETTINGS } from "./settings";

const SIGN = "\n\nSalam,\nRTI Institute";
const TEMPLATES: [string, string, string, string][] = [
  ["account.set_password", "Undangan akun", "Aktifkan akun RTI CERT Anda", "Halo {{nama}},\n\nAkun RTI CERT Anda sudah disiapkan. Buat kata sandi melalui tautan ini:\n{{tautan}}\n\nTautan berlaku {{jam}} jam dan hanya dapat dipakai sekali."],
  ["account.reset_password", "Atur ulang kata sandi", "Atur ulang kata sandi RTI CERT", "Halo {{nama}},\n\nGunakan tautan ini untuk membuat kata sandi baru:\n{{tautan}}\n\nTautan berlaku {{jam}} jam. Abaikan email ini bila Anda tidak memintanya; kata sandi lama tetap berlaku."],
  ["account.verify_email", "Verifikasi email", "Verifikasi email Anda untuk RTI CERT", "Halo {{nama}},\n\nTerima kasih sudah mendaftar. Aktifkan akun Anda melalui tautan ini:\n{{tautan}}\n\nTautan berlaku {{jam}} jam."],
  ["enrollment.confirmed", "Pendaftaran dikonfirmasi", "Pendaftaran Anda dikonfirmasi: {{program}}", "Halo {{nama}},\n\nPendaftaran Anda untuk {{program}} sudah dikonfirmasi.\n\nJadwal: {{jadwal}}\nNomor registrasi: {{nomor}}\n\nLihat jadwal sesi dan materi di portal peserta:\n{{tautan}}"],
  ["enrollment.rejected", "Pendaftaran ditolak", "Pendaftaran {{program}} belum dapat diterima", "Halo {{nama}},\n\nMohon maaf, pendaftaran Anda ({{nomor}}) untuk {{program}} belum dapat kami terima.\n\nAlasan: {{alasan}}\n\nAnda dapat memilih jadwal lain di portal peserta:\n{{tautan}}"],
  ["enrollment.cancelled", "Pendaftaran dibatalkan", "Pendaftaran {{program}} dibatalkan", "Halo {{nama}},\n\nPendaftaran Anda ({{nomor}}) untuk {{program}} dibatalkan.\n\nAlasan: {{alasan}}\n\nHubungi kami melalui portal bila ini tidak sesuai:\n{{tautan}}"],
  ["training.reminder", "Pengingat jadwal", "Pengingat: {{program}} segera dimulai", "Halo {{nama}},\n\n{{program}} akan berlangsung pada {{jadwal}}.\n\nPeriksa jadwal sesi, lokasi atau tautan pertemuan, dan materi di portal:\n{{tautan}}"],
  ["training.rescheduled", "Perubahan jadwal", "Jadwal {{program}} berubah", "Halo {{nama}},\n\nJadwal sesi {{topik}} pada {{program}} berubah.\n\nSemula: {{lama}}\nMenjadi: {{baru}}\n\nJadwal terbaru tersedia di portal:\n{{tautan}}"],
  ["training.feedback", "Permintaan evaluasi", "Bagaimana pelatihan {{program}}?", "Halo {{nama}},\n\nTerima kasih sudah mengikuti {{program}}. Isi evaluasi singkat berikut agar kami dapat memperbaiki pelatihan berikutnya:\n{{tautan}}\n\nPada sebagian program, evaluasi menjadi syarat penerbitan sertifikat."],
  ["certificate.issued", "Sertifikat terbit", "Sertifikat Anda sudah terbit: {{program}}", "Halo {{nama}},\n\nSelamat, sertifikat Anda untuk {{program}} sudah terbit dengan nomor {{nomor}}. Berkas PDF terlampir.\n\nSiapa pun dapat memeriksa keasliannya melalui tautan ini:\n{{tautan}}"],
  ["certificate.status", "Perubahan status sertifikat", "Status sertifikat {{nomor}} berubah", "Halo {{nama}},\n\nSertifikat {{nomor}} untuk {{program}} {{status}}.\n\nAlasan: {{alasan}}\n\nBalas melalui tiket layanan di portal bila Anda memerlukan penjelasan."],
  ["certificate.renewal", "Pengingat perpanjangan", "Sertifikat {{nomor}} berakhir dalam {{sisa}} hari", "Halo {{nama}},\n\nSertifikat {{nomor}} untuk {{program}} berlaku sampai {{tanggal}}, atau {{sisa}} hari lagi.\n\nAjukan perpanjangan melalui portal:\n{{tautan}}"],
  ["ticket.update", "Pembaruan tiket", "Tiket {{nomor}}: {{status}}", "Halo {{nama}},\n\nTiket {{nomor}} kini berstatus {{status}}.\n\n{{alasan}}\n\nLihat rinciannya di portal:\n{{tautan}}"],
];
const INTEGRATIONS: [string, string, string, string, string][] = [
  ["rtiinstitute", "Situs rtiinstitute.id", "outbound", "Konten pemasaran, SEO, harga publik", "RTI CERT menyediakan katalog kelas dan verifikasi melalui API publik."],
  ["trainlive", "TrainLive", "inbound", "Kehadiran, kuis, pre-test, dan post-test di kelas langsung", "Kontrak API v1 siap di sisi RTI CERT. TrainLive perlu mengirim data setelah kelas ditutup."],
  ["camsrti", "CAMSRTI", "inbound", "Program akademik dan status penyelesaian CyberAcademy", "Memakai kontrak hasil belajar yang sama dengan TrainLive."],
  ["rticore", "RTICORE", "inbound", "Pelanggan, kontrak, invoice, dan pembayaran", "RTI CERT hanya menyimpan referensi. Pembukuan tetap di RTICORE."],
];
const GATES: [string, string, string][] = [
  ["G01", "Seluruh modul dalam cakupan rilis berfungsi", "P1"], ["G02", "Alur bisnis kritis lulus uji", "P0"], ["G03", "Tidak ada temuan Critical atau High yang terbuka", "P0"], ["G04", "Seluruh pemeriksaan CI lulus", "P0"], ["G05", "Login, MFA, dan pemulihan kata sandi lulus", "P0"],
  ["G06", "Pendaftaran peserta lulus", "P0"], ["G07", "Penjadwalan dan absensi lulus", "P0"], ["G08", "Penilaian dan kelayakan lulus", "P0"], ["G09", "Persetujuan sertifikat lulus", "P0"], ["G10", "Penerbitan PDF lulus", "P0"], ["G11", "Verifikasi QR Code lulus pada domain produksi", "P0"], ["G12", "Pengiriman email lulus dengan SMTP RTI Institute", "P0"],
  ["G13", "Portal peserta berfungsi", "P0"], ["G14", "Isolasi data korporasi terverifikasi", "P0"], ["G15", "Pencadangan dan pemulihan Neon sudah diuji", "P0"], ["G16", "Tampilan ponsel dan tablet terverifikasi", "P1"], ["G17", "Prosedur deployment dan rollback tersedia", "P1"], ["G18", "Dokumentasi operasional tersedia", "P1"], ["G19", "Tinjauan independen selesai", "P0"], ["G20", "Pemilik bisnis memberikan penerimaan", "P0"],
];
/** Aman dijalankan ulang: matriks peran disamakan dengan kode, data lain hanya diisi bila belum ada. */
export async function seedReference(db: Db) {
  await db.insert(permissions).values(Object.entries(PERMISSIONS).map(([code, description]) => ({ code, description }))).onConflictDoUpdate({ target: permissions.code, set: { description: sql`excluded.description` } });
  await db.insert(roles).values(Object.entries(ROLES).map(([code, r]) => ({ code, name: r.name, description: r.description, scope: r.scope }))).onConflictDoUpdate({ target: roles.code, set: { name: sql`excluded.name`, description: sql`excluded.description`, scope: sql`excluded.scope` } });
  await db.delete(rolePermissions);
  await db.insert(rolePermissions).values(Object.entries(ROLES).flatMap(([roleCode, r]) => (r.permissions as string[]).map((permissionCode) => ({ roleCode, permissionCode }))));
  await db.insert(organizations).values({ code: "RTI", name: "RTI Institute", legalName: "PT Riset Teknologi Indonesia", website: "https://rtiinstitute.id" }).onConflictDoNothing();
  await db.insert(notificationTemplates).values(TEMPLATES.map(([code, name, subject, body]) => ({ code, name, subject, body: body + SIGN }))).onConflictDoNothing();
  await db.insert(systemSettings).values(Object.entries(SETTINGS).map(([key, s]) => ({ key, value: s.default, description: s.label }))).onConflictDoNothing();
  await db.insert(integrationConfigs).values(INTEGRATIONS.map(([code, name, direction, sourceOfTruth, notes]) => ({ code, name, direction, sourceOfTruth, notes, enabled: false }))).onConflictDoNothing();
  await db.insert(releaseGates).values(GATES.map(([code, name, priority]) => ({ code, name, priority }))).onConflictDoNothing();
}
