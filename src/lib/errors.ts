/** Kesalahan yang aman ditampilkan ke pengguna. Kesalahan lain dicatat dan ditampilkan sebagai pesan umum. */
export class UserError extends Error {}

const DATABASE_MESSAGES: Record<string, string> = {
  segregation_of_duties: "Pengaju, pemeriksa, dan penyetuju harus orang yang berbeda.",
  application_transition_invalid: "Status pengajuan sudah berubah. Muat ulang halaman.",
  application_content_locked: "Isi pengajuan terkunci selama proses persetujuan.",
  certificate_requires_approved_application: "Sertifikat hanya dapat terbit dari pengajuan yang sudah disetujui.",
  certificate_transition_invalid: "Status sertifikat tidak dapat diubah ke pilihan itu.",
  certificate_content_immutable: "Isi sertifikat yang sudah terbit tidak dapat diubah. Ajukan penerbitan ulang.",
};
const CONSTRAINT_MESSAGES: Record<string, string> = {
  participants_email_active: "Email sudah dipakai peserta lain.",
  users_email: "Email sudah dipakai akun lain.",
  enrollments_batch_participant_active: "Peserta sudah terdaftar di kelas ini.",
  certification_applications_enrollment: "Peserta ini sudah diajukan untuk sertifikat.",
  certification_applications_source_open: "Masih ada pengajuan terbuka untuk sertifikat ini.",
  certificate_renewals_open: "Permintaan perpanjangan untuk sertifikat ini masih diproses.",
};
type PgLike = { code?: string; constraint?: string; message?: string; cause?: unknown };

export function explain(error: unknown): string {
  if (error instanceof UserError) return error.message;
  let e = error as PgLike;
  while (e && !e.code && e.cause) e = e.cause as PgLike;
  if (e?.code === "23505") return CONSTRAINT_MESSAGES[e.constraint ?? ""] ?? "Kode atau data yang sama sudah ada.";
  if (e?.code === "23503") return "Data masih terhubung dengan data lain.";
  if (e?.code === "42501") return "Anda tidak berwenang melakukan tindakan ini.";
  const known = Object.keys(DATABASE_MESSAGES).find((k) => e?.message?.includes(k));
  if (known) return DATABASE_MESSAGES[known]!;
  console.error(JSON.stringify({ level: "error", at: new Date().toISOString(), message: e?.message ?? String(error), code: e?.code }));
  return "Terjadi kesalahan pada sistem. Coba lagi, lalu hubungi administrator bila berulang.";
}
