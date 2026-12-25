import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asPublic, asSystem, closeDb, withDb, type DbIdentity } from "@/db/client";
import * as s from "@/db/schema";
import { controlCertificate, decide, evaluateBatch, expireCertificates, issueCertificate, submitBatch, submitFollowUp } from "@/lib/certification";
import { sha256 } from "@/lib/crypto";
import { addDays, today } from "@/lib/labels";
import { nextSequence } from "@/lib/numbering";
import { checkInByToken, closeBatch, createAttendanceToken, decideEnrollment, enroll, notifyScheduleChange, recordAttendance, replaceParticipant, saveResults, scheduleConflicts, validateAttendance } from "@/lib/training";
import { seedSynthetic, type Synthetic } from "../scripts/synthetic";
import { resetDatabase } from "./reset";

let x: Synthetic;
const staff = (k: string): DbIdentity => ({ scope: "staff", userId: x.people[k]!.userId });
const as = <T>(k: string, run: Parameters<typeof withDb<T>>[1]) => withDb<T>(staff(k), run);
const who = (k: string) => x.people[k]!;
/** Pesan pemicu database dibungkus Drizzle, jadi rantai penyebabnya ikut dibaca. */
const failure = async (p: Promise<unknown>) => { try { await p; } catch (e) { let m = "", c = e as Error | undefined; while (c) { m += ` ${c.message}`; c = c.cause as Error | undefined; } return m; } throw new Error("Seharusnya gagal."); };
beforeAll(async () => { await resetDatabase(); x = await seedSynthetic(); });
afterAll(closeDb);

describe("pendaftaran dan jadwal", () => {
  it("menolak pendaftaran ganda pada kelas yang sama", async () => {
    expect(await failure(as("maker", (db) => enroll(db, who("maker"), { batchId: x.done.id, participantId: x.persons[0]!.id, channel: "admin" })))).toMatch(/enrollments_batch_participant_active/);
  });
  it("tidak melampaui kapasitas walau pendaftaran datang serentak", async () => {
    const results = await Promise.all(x.persons.slice(0, 5).map((p) => as("maker", (db) => enroll(db, who("maker"), { batchId: x.open.id, participantId: p.id, channel: "admin" }))));
    expect(results.filter((r) => r.status === "pending")).toHaveLength(2);
    expect(results.filter((r) => r.status === "waitlisted")).toHaveLength(3);
    for (const r of results.slice(0, 5).filter((q) => q.status === "pending")) await as("maker", (db) => decideEnrollment(db, who("maker"), r.id, "confirmed", null));
    expect(await failure(as("maker", (db) => decideEnrollment(db, who("maker"), results.find((q) => q.status === "waitlisted")!.id, "confirmed", null)))).toMatch(/Kapasitas/);
  });
  it("kelas korporat menolak peserta perusahaan lain", async () => {
    expect(await failure(as("maker", (db) => enroll(db, who("maker"), { batchId: x.corp.id, participantId: x.persons[4]!.id, channel: "admin" })))).toMatch(/perusahaan tersebut/);
  });
  it("mengganti peserta tanpa menambah kursi, dan memberi tahu perubahan jadwal", async () => {
    const [e] = await asSystem((db) => db.select().from(s.enrollments).where(sql`${s.enrollments.batchId} = ${x.open.id} and ${s.enrollments.status} = 'confirmed'`));
    await as("maker", (db) => replaceParticipant(db, who("maker"), e!.id, x.persons[7]!.id, "Berhalangan hadir karena tugas."));
    const rows = await asSystem((db) => db.select().from(s.enrollments).where(eq(s.enrollments.batchId, x.open.id)));
    expect(rows.filter((r) => r.status === "confirmed")).toHaveLength(2); expect(rows.find((r) => r.id === e!.id)).toMatchObject({ status: "replaced" });
    expect(await failure(as("maker", (db) => replaceParticipant(db, who("maker"), e!.id, x.persons[6]!.id, "Berhalangan hadir karena tugas.")))).toMatch(/terkonfirmasi/);
    const [session] = await asSystem((db) => db.select().from(s.trainingSessions).where(eq(s.trainingSessions.batchId, x.open.id)));
    await asSystem((db) => db.update(s.trainingSessions).set({ startsAt: new Date(session!.startsAt.getTime() + 3_600_000) }).where(eq(s.trainingSessions.id, session!.id)));
    expect(await as("maker", (db) => notifyScheduleChange(db, session!.id, session!, 2))).toBe(2); expect(await as("maker", (db) => notifyScheduleChange(db, session!.id, { ...session!, startsAt: new Date(session!.startsAt.getTime() + 3_600_000) }, 3))).toBe(0);
  });
  it("menemukan bentrok instruktur dan ruang", async () => {
    const s1 = x.sessions[0]!;
    const found = await as("maker", (db) => scheduleConflicts(db, { id: null, batchId: x.corp.id, startsAt: s1.startsAt, endsAt: s1.endsAt, instructorId: null, venueId: null }));
    expect(found.join(" ")).toMatch(/Instruktur sudah mengajar.*Ruang sudah dipakai/);
  });
});

describe("kehadiran", () => {
  it("QR absensi menolak token kedaluwarsa dan peserta di luar kelas", async () => {
    const now = Date.now();
    const [session] = await asSystem((db) => db.insert(s.trainingSessions).values({ batchId: x.corp.id, sequence: 9, topic: "Sesi QR", startsAt: new Date(now - 60_000), endsAt: new Date(now + 3_600_000) }).returning());
    const e = await as("maker", async (db) => { const r = await enroll(db, who("maker"), { batchId: x.corp.id, participantId: x.persons[0]!.id, channel: "admin" }); await decideEnrollment(db, who("maker"), r.id, "confirmed", null); return r; });
    const { token } = await as("maker", (db) => createAttendanceToken(db, who("maker"), session!.id, "check_in"));
    await asSystem((db) => checkInByToken(db, who("peserta1"), x.persons[0]!.id, token));
    const [rec] = await asSystem((db) => db.select().from(s.attendanceRecords).where(eq(s.attendanceRecords.enrollmentId, e.id)));
    expect(rec).toMatchObject({ status: "present", method: "qr" });
    expect(await failure(asSystem((db) => checkInByToken(db, who("peserta5"), x.persons[4]!.id, token)))).toMatch(/tidak terdaftar/);
    await asSystem((db) => db.update(s.attendanceTokens).set({ expiresAt: new Date(now - 1000) }));
    expect(await failure(asSystem((db) => checkInByToken(db, who("peserta1"), x.persons[0]!.id, token)))).toMatch(/kedaluwarsa/);
  });
  it("kelas tidak dapat ditutup sebelum kehadiran divalidasi", async () => {
    expect(await failure(as("maker", (db) => closeBatch(db, who("maker"), x.done.id, "Pelatihan berjalan sesuai agenda.")))).toMatch(/Validasi kehadiran/);
    for (const [i, session] of x.sessions.entries()) {
      // Peserta ke-8 hadir pada satu dari dua sesi (50%), sehingga tidak memenuhi syarat 80%.
      const marks = Object.fromEntries(x.enrolled.map((id, n) => [id, n === 7 && i === 1 ? "absent" : "present"] as const));
      const { [x.enrolled[0]!]: first, ...partial } = marks;
      await as("maker", (db) => recordAttendance(db, who("maker"), session.id, partial));
      expect(await failure(as("maker", (db) => validateAttendance(db, who("maker"), session.id, true)))).toMatch(/1 peserta tanpa catatan/);
      await as("maker", (db) => recordAttendance(db, who("maker"), session.id, { [x.enrolled[0]!]: first! }));
      await as("maker", (db) => validateAttendance(db, who("maker"), session.id, true));
    }
    // Peserta ke-7 mendapat nilai di bawah ambang 70.
    await as("maker", (db) => saveResults(db, who("maker"), x.done.id, "final", Object.fromEntries(x.enrolled.map((id, n) => [id, n === 6 ? 55 : 88]))));
    expect(await as("maker", (db) => closeBatch(db, who("maker"), x.done.id, "Pelatihan berjalan sesuai agenda."))).toBe(8);
    const history = await asSystem((db) => db.select().from(s.learningHistories));
    expect(history.filter((h) => h.outcome === "completed")).toHaveLength(7);
  });
  it("nilai terkunci setelah kelas ditutup", async () => {
    expect(await failure(as("maker", (db) => saveResults(db, who("maker"), x.done.id, "final", { [x.enrolled[6]!]: 100 })))).toMatch(/sudah ditutup/);
  });
});

describe("kelayakan dan persetujuan", () => {
  let apps: (typeof s.certificationApplications.$inferSelect)[];
  it("menahan peserta yang kurang hadir atau nilainya kurang", async () => {
    const { candidates } = await as("maker", (db) => evaluateBatch(db, x.done.id));
    expect(candidates.filter((c) => c.eligible)).toHaveLength(6);
    const low = candidates.find((c) => c.enrollmentId === x.enrolled[7])!;
    expect(low.checks.filter((c) => !c.passed).map((c) => c.rule)).toEqual(["min_attendance"]);
    expect(await failure(as("maker", (db) => submitBatch(db, who("maker"), x.done.id, [x.enrolled[6]!])))).toMatch(/Nilai akhir minimum/);
  });
  it("mengajukan peserta yang layak satu kali saja", async () => {
    expect(await as("maker", (db) => submitBatch(db, who("maker"), x.done.id, x.enrolled.slice(0, 6)))).toBe(6);
    expect(await failure(as("maker", (db) => submitBatch(db, who("maker"), x.done.id, x.enrolled.slice(0, 6))))).toMatch(/sudah diajukan/);
    apps = await asSystem((db) => db.select().from(s.certificationApplications));
  });
  it("pengaju tidak dapat memeriksa, dan pemeriksa tidak dapat menyetujui", async () => {
    const id = apps[0]!.id;
    expect(await failure(as("maker", (db) => decide(db, who("maker"), [id], "check", true, null)))).toMatch(/orang yang berbeda/);
    await as("checker", (db) => decide(db, who("checker"), apps.map((a) => a.id), "check", true, null));
    expect(await failure(as("checker", (db) => decide(db, who("checker"), [id], "approve", true, null)))).toMatch(/orang yang berbeda/);
  });
  it("database menolak pelanggaran pemisahan tugas walau aplikasi dilewati", async () => {
    const id = apps[0]!.id;
    const set = (k: string, v: Partial<typeof s.certificationApplications.$inferInsert>) => failure(as(k, (db) => db.update(s.certificationApplications).set(v).where(eq(s.certificationApplications.id, id))));
    expect(await set("checker", { approverId: who("checker").userId, status: "approved" })).toMatch(/segregation_of_duties/);
    expect(await set("maker", { approverId: who("approver").userId, status: "approved" })).toMatch(/approver_must_be_actor/);
    expect(await set("approver", { status: "approved" })).toMatch(/approver_required/);
    expect(await set("approver", { status: "issued" })).toMatch(/application_transition_invalid/);
    expect(await set("approver", { certificateName: "Nama Lain" })).toMatch(/application_content_locked/);
  });
  it("tidak menerbitkan sebelum disetujui, lewat layanan maupun langsung ke tabel", async () => {
    expect(await failure(issueCertificate(apps[0]!.id, who("checker")))).toMatch(/belum disetujui/);
    const forged = { certificateNo: "RTI/TRN/2026/999999", verificationToken: "x".repeat(43), participantId: apps[0]!.participantId, certificateType: "completion", recipientName: apps[0]!.certificateName, programTitle: "Palsu", issuerName: "RTI", issuedAt: new Date() };
    expect(await failure(asSystem((db) => db.insert(s.certificates).values(forged)))).toMatch(/certificate_requires_approval/);
    expect(await failure(asSystem((db) => db.insert(s.certificates).values({ ...forged, applicationId: apps[0]!.id })))).toMatch(/requires_approved_application/);
  });
  it("penolakan memerlukan alasan dan dapat diajukan kembali", async () => {
    const id = apps[5]!.id;
    expect(await failure(as("approver", (db) => decide(db, who("approver"), [id], "approve", false, "singkat")))).toMatch(/minimal 10/);
    await as("approver", (db) => decide(db, who("approver"), [id], "approve", false, "Ejaan gelar perlu dipastikan."));
    await as("maker", (db) => submitBatch(db, who("maker"), x.done.id, [apps[5]!.enrollmentId!]));
    const [again] = await asSystem((db) => db.select().from(s.certificationApplications).where(eq(s.certificationApplications.id, id)));
    expect(again).toMatchObject({ status: "pending_check", round: 2, checkerId: null, approverId: null });
    await as("checker", (db) => decide(db, who("checker"), [id], "check", true, null));
  });
  it("menerbitkan massal tanpa nomor ganda walau tombol ditekan serentak", async () => {
    await as("approver", (db) => decide(db, who("approver"), apps.map((a) => a.id), "approve", true, null));
    const results = await Promise.all([...apps, ...apps].map((a) => issueCertificate(a.id, who("checker"))));
    expect(results.filter((r) => r.created)).toHaveLength(6);
    expect(new Set(results.map((r) => r.certificateNo)).size).toBe(6);
    const rows = await asSystem((db) => db.select().from(s.certificates).orderBy(s.certificates.certificateNo));
    expect(rows.map((r) => r.certificateNo.slice(-6))).toEqual(["000001", "000002", "000003", "000004", "000005", "000006"]);
    expect(rows[0]!.certificateNo).toMatch(/^RTI\/TRN\/\d{4}\/000001$/);
  });
  it("hash tersimpan sama dengan isi PDF dan nomor urut tetap unik pada 40 permintaan serentak", async () => {
    const docs = await asSystem((db) => db.select({ d: s.certificateDocuments, c: s.certificates }).from(s.certificateDocuments).innerJoin(s.certificates, eq(s.certificates.id, s.certificateDocuments.certificateId)));
    expect(docs).toHaveLength(6);
    for (const { d, c } of docs) { expect(d.content.subarray(0, 5).toString()).toBe("%PDF-"); expect(sha256(d.content)).toBe(c.documentSha256); }
    const n = await Promise.all(Array.from({ length: 40 }, () => asSystem((db) => nextSequence(db, "UJI", 2030))));
    expect(new Set(n).size).toBe(40);
  });
});

describe("siklus hidup sertifikat", () => {
  const all = () => asSystem((db) => db.select().from(s.certificates).orderBy(s.certificates.certificateNo));
  it("isi dan dokumen sertifikat tidak dapat diubah atau dihapus", async () => {
    const [c] = await all();
    expect(await failure(asSystem((db) => db.update(s.certificates).set({ recipientName: "Orang Lain" }).where(eq(s.certificates.id, c!.id))))).toMatch(/content_immutable/);
    expect(await failure(asSystem((db) => db.delete(s.certificates).where(eq(s.certificates.id, c!.id))))).toMatch(/permission denied/);
    expect(await failure(asSystem((db) => db.update(s.certificateDocuments).set({ size: 1 })))).toMatch(/permission denied/);
  });
  it("penangguhan, pemulihan, dan pencabutan tercermin pada verifikasi publik", async () => {
    const [c] = await all();
    const look = async () => (await asPublic((db) => db.execute<{ r: { status: string } }>(sql`select public_certificate(${c!.verificationToken}) r`))).rows[0]!.r.status;
    expect(await look()).toBe("active");
    await as("approver", (db) => controlCertificate(db, who("approver"), c!.id, "suspend", "Menunggu klarifikasi data."));
    expect(await look()).toBe("suspended");
    await as("approver", (db) => controlCertificate(db, who("approver"), c!.id, "restore", "Klarifikasi data selesai."));
    await as("approver", (db) => controlCertificate(db, who("approver"), c!.id, "revoke", "Pelanggaran ketentuan ujian."));
    expect(await look()).toBe("revoked");
    expect(await failure(as("approver", (db) => controlCertificate(db, who("approver"), c!.id, "restore", "Mencoba memulihkan kembali.")))).toMatch(/tidak berlaku/);
  });
  it("koreksi nama diterbitkan ulang dengan nomor baru dan persetujuan penuh", async () => {
    const c = (await all())[1]!;
    await asSystem((db) => db.update(s.participants).set({ fullName: "Nama Terkoreksi Uji, M.Kom." }).where(eq(s.participants.id, c.participantId)));
    const id = await as("maker", (db) => submitFollowUp(db, who("maker"), c.id, "reissue", "Koreksi gelar atas permintaan peserta."));
    await as("checker", (db) => decide(db, who("checker"), [id], "check", true, null)); await as("approver", (db) => decide(db, who("approver"), [id], "approve", true, null));
    const fresh = await issueCertificate(id, who("checker"));
    const rows = await all();
    expect(rows.find((r) => r.id === c.id)!.status).toBe("superseded");
    expect(rows.find((r) => r.id === fresh.id)).toMatchObject({ status: "active", recipientName: "Nama Terkoreksi Uji, M.Kom.", replacesId: c.id, validUntil: c.validUntil });
  });
  it("sertifikat kedaluwarsa ditandai otomatis", async () => {
    const c = (await all())[2]!;
    // Masa berlaku tidak dapat diubah aplikasi, jadi pemicu dimatikan sementara oleh pemilik skema khusus untuk uji ini.
    const { Client } = await import("pg");
    const owner = new Client({ connectionString: process.env.DATABASE_URL!.replace("rticert_app", "rticert_owner") });
    await owner.connect();
    await owner.query("ALTER TABLE certificates DISABLE TRIGGER guard_certificate");
    await owner.query("UPDATE certificates SET valid_until = $1 WHERE id = $2", [addDays(today(), -1), c.id]);
    await owner.query("ALTER TABLE certificates ENABLE TRIGGER guard_certificate");
    await owner.end();
    expect(await asSystem(expireCertificates)).toBe(1);
    expect((await all()).find((r) => r.id === c.id)!.status).toBe("expired");
  });
});

describe("audit", () => {
  it("rantai audit utuh, dan perubahan langsung terdeteksi", async () => {
    const check = async () => (await asSystem((db) => db.execute<{ checked: string; broken_at: string | null }>(sql`select * from verify_audit_chain()`))).rows[0]!;
    const before = await check();
    expect(Number(before.checked)).toBeGreaterThan(40);
    expect(before.broken_at).toBeNull();
    expect(await failure(asSystem((db) => db.execute(sql`update audit_logs set action = 'x' where seq = 3`)))).toMatch(/permission denied/);
    const { Client } = await import("pg");
    const owner = new Client({ connectionString: process.env.DATABASE_URL!.replace("rticert_app", "rticert_owner") });
    await owner.connect();
    await owner.query("ALTER TABLE audit_logs DISABLE TRIGGER append_only; UPDATE audit_logs SET action = 'diubah' WHERE seq = 5; ALTER TABLE audit_logs ENABLE TRIGGER append_only");
    await owner.end();
    expect(Number((await check()).broken_at)).toBe(5);
  });
});
