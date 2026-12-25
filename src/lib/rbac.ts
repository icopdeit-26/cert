/** Sumber tunggal matriks peran. Skrip seed menyalinnya ke database; runtime membaca dari database. */
export const PERMISSIONS = {
  "master.read": "Melihat data induk",
  "master.write": "Mengelola data induk dan referensi",
  "clients.read": "Melihat pelanggan korporasi",
  "clients.write": "Mengelola pelanggan korporasi",
  "participants.read": "Melihat data peserta",
  "participants.write": "Mengelola data peserta",
  "participants.import": "Mengunggah impor data",
  "imports.approve": "Menyetujui impor data",
  "instructors.read": "Melihat instruktur dan asesor",
  "instructors.write": "Mengelola instruktur dan asesor",
  "instructors.fee": "Melihat honorarium",
  "catalog.read": "Melihat katalog pelatihan",
  "catalog.write": "Mengelola katalog, silabus, dan kompetensi",
  "planning.read": "Melihat rencana pelatihan",
  "planning.write": "Mengelola rencana pelatihan",
  "batches.read": "Melihat jadwal dan kelas",
  "batches.write": "Mengelola jadwal dan kelas",
  "enrollments.read": "Melihat pendaftaran",
  "enrollments.write": "Mendaftarkan peserta",
  "enrollments.approve": "Memutuskan pendaftaran",
  "attendance.write": "Mencatat dan memvalidasi kehadiran",
  "materials.write": "Mengelola materi pelatihan",
  "assessments.read": "Melihat hasil asesmen",
  "assessments.write": "Mengelola soal, ujian, dan nilai",
  "competency.decide": "Memutuskan kompeten atau belum kompeten",
  "evaluations.read": "Melihat evaluasi pelatihan",
  "schemes.write": "Mengelola skema dan aturan kelayakan",
  "templates.write": "Merancang template sertifikat",
  "templates.publish": "Menerbitkan versi template",
  "certification.submit": "Mengajukan sertifikat (maker)",
  "certification.check": "Memeriksa pengajuan (checker)",
  "certification.approve": "Menyetujui pengajuan (approver)",
  "certification.issue": "Menjalankan penerbitan setelah persetujuan",
  "certificates.read": "Melihat sertifikat",
  "certificates.control": "Menangguhkan, memulihkan, dan mencabut sertifikat",
  "tickets.read": "Melihat tiket layanan",
  "tickets.write": "Menangani tiket layanan",
  "notifications.write": "Mengelola notifikasi",
  "commercial.read": "Melihat referensi komersial",
  "commercial.write": "Mengelola referensi komersial",
  "reports.read": "Melihat dasbor dan laporan",
  "quality.write": "Mengelola UAT dan gerbang rilis",
  "privacy.write": "Menangani permintaan privasi",
  "integrations.write": "Mengelola integrasi",
  "users.write": "Mengelola pengguna dan peran",
  "audit.read": "Melihat jejak audit dan peristiwa keamanan",
  "settings.write": "Mengubah pengaturan sistem",
} as const;
export type Permission = keyof typeof PERMISSIONS;
export type Scope = "staff" | "delivery" | "corporate" | "participant";
type Role = { name: string; description: string; scope: Scope; permissions: Permission[] };

const READ_OPS: Permission[] = ["master.read", "clients.read", "participants.read", "instructors.read", "catalog.read", "planning.read", "batches.read", "enrollments.read", "assessments.read", "evaluations.read", "certificates.read", "tickets.read", "reports.read"];

export const ROLES = {
  super_admin: { name: "Super Administrator", scope: "staff", description: "Mengelola pengguna, peran, dan pengaturan. Tidak memiliki hak persetujuan sertifikat.",
    permissions: [...READ_OPS, "master.write", "clients.write", "participants.write", "instructors.write", "catalog.write", "planning.write", "batches.write", "enrollments.write", "notifications.write", "tickets.write", "quality.write", "privacy.write", "integrations.write", "users.write", "audit.read", "settings.write"] },
  executive: { name: "Executive Management", scope: "staff", description: "Memantau kinerja melalui dasbor dan laporan.", permissions: [...READ_OPS, "commercial.read", "audit.read"] },
  training_manager: { name: "Training Manager", scope: "staff", description: "Merencanakan program, jadwal, dan instruktur.",
    permissions: [...READ_OPS, "master.write", "clients.write", "participants.write", "instructors.write", "instructors.fee", "catalog.write", "planning.write", "batches.write", "enrollments.write", "enrollments.approve", "attendance.write", "materials.write", "assessments.write", "schemes.write", "tickets.write"] },
  training_admin: { name: "Training Administrator", scope: "staff", description: "Menjalankan administrasi kelas dan mengajukan sertifikat sebagai maker.",
    permissions: [...READ_OPS, "clients.write", "participants.write", "participants.import", "batches.write", "enrollments.write", "enrollments.approve", "attendance.write", "materials.write", "assessments.write", "certification.submit", "tickets.write", "notifications.write"] },
  program_coordinator: { name: "Program Coordinator", scope: "staff", description: "Mengoordinasikan pelaksanaan kelas.",
    permissions: ["master.read", "clients.read", "participants.read", "instructors.read", "catalog.read", "planning.read", "batches.read", "batches.write", "enrollments.read", "enrollments.write", "attendance.write", "materials.write", "evaluations.read", "assessments.read", "tickets.read", "tickets.write", "reports.read"] },
  registration_officer: { name: "Registration Officer", scope: "staff", description: "Memproses pendaftaran dan data peserta.",
    permissions: ["clients.read", "participants.read", "participants.write", "participants.import", "catalog.read", "batches.read", "enrollments.read", "enrollments.write", "enrollments.approve", "tickets.read", "tickets.write"] },
  instructor: { name: "Instructor", scope: "delivery", description: "Mengelola kelas yang ditugaskan.", permissions: ["batches.read", "enrollments.read", "attendance.write", "assessments.read", "assessments.write"] },
  facilitator: { name: "Facilitator", scope: "delivery", description: "Membantu pelaksanaan dan absensi kelas yang ditugaskan.", permissions: ["batches.read", "enrollments.read", "attendance.write"] },
  assessor: { name: "Assessor", scope: "delivery", description: "Memutuskan kompetensi peserta pada kelas yang ditugaskan.", permissions: ["batches.read", "enrollments.read", "assessments.read", "competency.decide"] },
  certification_officer: { name: "Certification Officer", scope: "staff", description: "Memeriksa pengajuan dan menjalankan penerbitan.",
    permissions: ["participants.read", "catalog.read", "batches.read", "enrollments.read", "assessments.read", "certificates.read", "certification.check", "certification.issue", "schemes.write", "templates.write", "tickets.read", "tickets.write", "reports.read"] },
  certification_approver: { name: "Certification Approver", scope: "staff", description: "Pejabat berwenang yang menyetujui, menangguhkan, dan mencabut sertifikat.",
    permissions: ["participants.read", "catalog.read", "batches.read", "enrollments.read", "assessments.read", "certificates.read", "certification.approve", "certificates.control", "templates.publish", "imports.approve", "reports.read"] },
  quality_assurance: { name: "Quality Assurance", scope: "staff", description: "Memeriksa mutu pelatihan, sertifikasi, dan rilis.", permissions: [...READ_OPS, "certification.check", "quality.write", "privacy.write", "audit.read"] },
  finance_officer: { name: "Finance Officer", scope: "staff", description: "Mengelola referensi invoice dan status pembayaran.", permissions: ["clients.read", "batches.read", "enrollments.read", "commercial.read", "commercial.write", "instructors.read", "instructors.fee", "reports.read"] },
  corporate_admin: { name: "Corporate Client Administrator", scope: "corporate", description: "Mengelola peserta dari perusahaannya sendiri.", permissions: [] },
  participant: { name: "Participant", scope: "participant", description: "Mengakses pelatihan dan sertifikat miliknya sendiri.", permissions: [] },
} satisfies Record<string, Role>;
export type RoleCode = keyof typeof ROLES;

/** Kombinasi peran yang membuat satu orang dapat meloloskan sertifikatnya sendiri. */
export const CONFLICTING_ROLES: [RoleCode, RoleCode][] = [
  ["training_admin", "certification_officer"], ["training_admin", "certification_approver"], ["training_admin", "quality_assurance"],
  ["certification_officer", "certification_approver"], ["quality_assurance", "certification_approver"],
  ["super_admin", "certification_approver"], ["super_admin", "training_admin"], ["super_admin", "certification_officer"], ["super_admin", "quality_assurance"],
];
export function roleProblem(codes: RoleCode[]): string | null {
  if (codes.length === 0) return "Pilih minimal satu peran.";
  const scopes = new Set(codes.map((c) => ROLES[c].scope));
  if (scopes.size > 1) return "Peran staf, pengajar, korporasi, dan peserta tidak dapat digabung dalam satu akun.";
  const clash = CONFLICTING_ROLES.find(([a, b]) => codes.includes(a) && codes.includes(b));
  return clash ? `${ROLES[clash[0]].name} tidak boleh dirangkap dengan ${ROLES[clash[1]].name} (pemisahan tugas).` : null;
}
