export const LABELS: Record<string, string> = {
  // umum
  active: "Aktif", inactive: "Tidak aktif", draft: "Draf", published: "Terbit", archived: "Diarsipkan",
  // pendaftaran & kelas
  pending: "Menunggu keputusan", waitlisted: "Daftar tunggu", confirmed: "Terkonfirmasi", completed: "Selesai", rejected: "Ditolak", cancelled: "Dibatalkan", replaced: "Digantikan",
  planned: "Direncanakan", open: "Dibuka", running: "Berjalan", closed: "Ditutup",
  present: "Hadir", late: "Terlambat", excused: "Izin", absent: "Tidak hadir",
  unverified: "Belum diverifikasi", cleared: "Lunas atau dijamin", unpaid: "Belum dibayar", partial: "Dibayar sebagian", paid: "Lunas", none: "Belum ada", issued: "Terbit",
  // sertifikasi
  pending_check: "Menunggu pemeriksaan", pending_approval: "Menunggu persetujuan", approved: "Disetujui", expired: "Kedaluwarsa", suspended: "Ditangguhkan", revoked: "Dicabut", superseded: "Digantikan versi baru",
  initial: "Penerbitan pertama", reissue: "Penerbitan ulang", renewal: "Perpanjangan", requested: "Diminta", submitted: "Diajukan",
  attendance: "Kehadiran", completion: "Penyelesaian pelatihan", passing: "Kelulusan", competency: "Kompetensi profesional",
  competent: "Kompeten", not_yet: "Belum kompeten", under_review: "Ditinjau", upheld: "Keputusan tetap", overturned: "Keputusan diubah",
  // layanan
  in_progress: "Diproses", resolved: "Diselesaikan", name_correction: "Koreksi nama", information: "Permintaan informasi", complaint: "Keluhan", inhouse: "Pelatihan in-house", low: "Rendah", normal: "Normal", high: "Tinggi",
  received: "Diterima", access: "Akses data", correction: "Perbaikan data", deletion: "Penghapusan data", withdrawal: "Penarikan persetujuan",
  // metode & jenis
  offline: "Tatap muka", online: "Daring", hybrid: "Hibrida", public: "Publik", corporate: "Korporat", webinar: "Webinar", workshop: "Lokakarya", executive: "Program eksekutif", academy: "Cybersecurity Academy", tot: "Training of Trainers", mentoring: "Pendampingan",
  room: "Ruang kelas", hotel: "Hotel", online_room: "Ruang daring", basic: "Dasar", intermediate: "Menengah", advanced: "Lanjut", expert: "Ahli",
  instructor: "Instruktur", facilitator: "Fasilitator", specialist: "Tenaga ahli", unavailable: "Tidak tersedia", available: "Tersedia",
  modul: "Modul", presentasi: "Presentasi", workbook: "Workbook", studi_kasus: "Studi kasus", referensi: "Referensi",
  choice: "Pilihan ganda", essay: "Esai", case: "Studi kasus", easy: "Mudah", medium: "Sedang", hard: "Sulit",
  pre: "Pre-test", post: "Post-test", final: "Ujian akhir", quiz: "Kuis", practical: "Praktik", rubric: "Rubrik", checklist: "Checklist",
  // sistem
  queued: "Antre", held: "Tertahan, SMTP belum diatur", sent: "Terkirim", failed: "Gagal", dead: "Gagal permanen", done: "Selesai", preview: "Pratinjau", pending_review: "Menunggu persetujuan", imported: "Diimpor",
  invited: "Diundang", disabled: "Dinonaktifkan", success: "Berhasil", not_run: "Belum diuji", passed: "Lulus", blocked: "Terhambat", backup: "Pencadangan", restore: "Uji pemulihan",
  self: "Mandiri", admin: "Administrator", import: "Impor", rti: "RTI Institute", partner: "Lembaga mitra", inbound: "Masuk", outbound: "Keluar", divisi: "Divisi", cabang: "Cabang", unit: "Unit bisnis",
  industry: "Industri", job: "Jabatan", location: "Lokasi", document: "Dokumen",
};
export const label = (value: string | null | undefined) => (value ? (LABELS[value] ?? value) : "–");
const GOOD = new Set(["active", "published", "confirmed", "completed", "issued", "approved", "sent", "done", "imported", "success", "passed", "resolved", "competent", "present", "paid", "cleared", "running", "open"]);
const WAIT = new Set(["pending", "waitlisted", "pending_check", "pending_approval", "queued", "held", "requested", "submitted", "in_progress", "invited", "unverified", "partial", "late", "excused", "preview", "pending_review", "received", "under_review", "planned"]);
const BAD = new Set(["rejected", "revoked", "suspended", "expired", "failed", "dead", "absent", "not_yet", "disabled", "blocked", "unpaid"]);
export const tone = (v: string) => (GOOD.has(v) ? "text-ok" : WAIT.has(v) ? "text-warn" : BAD.has(v) ? "text-bad" : "text-muted");

const JKT = "Asia/Jakarta";
const parse = (v: string | Date) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T00:00:00+07:00`) : new Date(v));
export const fmtDate = (v: string | Date | null | undefined, locale = "id-ID") => (v ? new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric", timeZone: JKT }).format(parse(v)) : "–");
export const fmtRange = (from: string, to: string | null | undefined, locale = "id-ID") =>
  to && to !== from ? new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric", timeZone: JKT }).formatRange(parse(from), parse(to)).replace(/\u2009/g, "") : fmtDate(from, locale);
export const fmtDateShort = (v: string | Date | null | undefined) => (v ? new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: JKT }).format(parse(v)) : "–");
export const fmtDateTime = (v: string | Date | null | undefined) => (v ? new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: JKT }).format(parse(v)) + " WIB" : "–");
export const fmtMoney = (v: number | null | undefined) => (v === null || v === undefined ? "–" : new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(v));
export const fmtNumber = (v: number | null | undefined, digits = 0) => (v === null || v === undefined || Number.isNaN(v) ? "–" : new Intl.NumberFormat("id-ID", { maximumFractionDigits: digits }).format(v));
export const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: JKT }).format(new Date());
/** Nilai input datetime-local dianggap waktu Jakarta. */
export const fromLocal = (v: string) => new Date(`${v}:00+07:00`);
export const toLocal = (v: Date | string | null) => (v ? new Date(new Date(v).getTime() + 7 * 3_600_000).toISOString().slice(0, 16) : "");
export const addMonths = (day: string, months: number) => {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
};
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
