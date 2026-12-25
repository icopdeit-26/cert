"use server";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { asSystem } from "@/db/client";
import { certificateRenewals, certificates, competencyAssessments, enrollments, participantConsents, participantProfiles, participants, privacyRequests, serviceTickets, trainingBatches, trainingEvaluations } from "@/db/schema";
import { attempt, str, type FormState } from "@/lib/action";
import { audit } from "@/lib/audit";
import { asActor, requireActor } from "@/lib/auth";
import { UserError } from "@/lib/errors";
import { saveAnswers, startAttempt, submitAttempt } from "@/lib/exams";
import { addDays, today } from "@/lib/labels";
import { limitOrThrow } from "@/lib/rate-limit";
import { POLICY_VERSION } from "@/lib/settings";
import { openTicket } from "@/lib/tickets";
import { checkInByToken, enroll } from "@/lib/training";

const me = async () => { const a = await requireActor("participant"); if (!a.participantId) throw new UserError("Akun ini belum terhubung dengan data peserta."); return { ...a, pid: a.participantId }; };
export async function register(batchId: string): Promise<FormState> {
  return attempt(async () => {
    const actor = await me();
    await limitOrThrow("register", actor.userId, 20, 3600);
    const [b] = await asActor(actor, (db) => db.select({ id: trainingBatches.id }).from(trainingBatches).where(and(eq(trainingBatches.id, batchId), eq(trainingBatches.registrationOpen, true))));
    if (!b) throw new UserError("Pendaftaran kelas ini tidak dibuka.");
    const row = await asSystem((db) => enroll(db, actor, { batchId, participantId: actor.pid, channel: "self" }), actor.userId);
    revalidatePath("/portal", "layout");
    return { ok: row.status === "waitlisted" ? `Kelas penuh. Anda masuk daftar tunggu dengan nomor ${row.registrationNo}.` : `Pendaftaran diterima dengan nomor ${row.registrationNo}. Kami mengirim email setelah dikonfirmasi.` };
  });
}
export async function checkIn(token: string): Promise<FormState> {
  return attempt(async () => {
    const actor = await me();
    await limitOrThrow("check-in", actor.userId, 20, 600);
    const r = await asSystem((db) => checkInByToken(db, actor, actor.pid, token), actor.userId);
    return { ok: `${r.purpose === "check_in" ? "Check-in" : "Check-out"} berhasil untuk sesi ${r.topic}.` };
  });
}
export async function sendEvaluation(enrollmentId: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await me(), num = (k: string, min: number, max: number) => { const n = Number(form.get(k)); if (form.get(k) === null || !Number.isInteger(n) || n < min || n > max) throw new UserError("Jawab seluruh pertanyaan penilaian."); return n; };
    await asActor(actor, async (db) => {
      const [e] = await db.select({ id: enrollments.id, batchId: enrollments.batchId, status: enrollments.status, ends: trainingBatches.endsOn }).from(enrollments).innerJoin(trainingBatches, eq(trainingBatches.id, enrollments.batchId)).where(eq(enrollments.id, enrollmentId));
      if (!e || !["confirmed", "completed"].includes(e.status) || e.ends > today()) throw new UserError("Evaluasi dibuka pada hari terakhir pelatihan.");
      await db.insert(trainingEvaluations).values({ enrollmentId, batchId: e.batchId, programScore: num("programScore", 1, 5), instructorScore: num("instructorScore", 1, 5), facilityScore: num("facilityScore", 1, 5), materialScore: num("materialScore", 1, 5), overallScore: num("overallScore", 1, 5), nps: num("nps", 0, 10), feedback: str(form, "feedback").slice(0, 2000) || null, recommendation: str(form, "recommendation").slice(0, 2000) || null });
      await audit(db, actor, "evaluation.submit", "enrollments", enrollmentId);
    });
    revalidatePath("/portal", "layout");
    return { ok: "Terima kasih, evaluasi Anda tersimpan." };
  });
}
export async function appeal(enrollmentId: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await me(), reason = str(form, "reason");
    if (reason.length < 20) throw new UserError("Uraikan alasan banding minimal 20 karakter.");
    const [d] = await asActor(actor, (db) => db.select().from(competencyAssessments).where(eq(competencyAssessments.enrollmentId, enrollmentId)));
    if (!d || d.decision !== "not_yet" || d.appealStatus !== "none") throw new UserError("Banding hanya untuk keputusan belum kompeten dan diajukan satu kali.");
    if (Date.now() - d.decidedAt.getTime() > 14 * 86_400_000) throw new UserError("Batas banding 14 hari sudah lewat.");
    await asSystem(async (db) => { await db.update(competencyAssessments).set({ appealStatus: "under_review", appealReason: reason }).where(eq(competencyAssessments.id, d.id)); await audit(db, actor, "competency.appeal", "enrollments", enrollmentId); });
    revalidatePath("/portal", "layout");
    return { ok: "Banding diterima dan akan ditinjau asesor." };
  });
}
export async function requestRenewal(certificateId: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await me(), statement = str(form, "reason");
    if (statement.length < 10) throw new UserError("Tulis keterangan minimal 10 karakter.");
    await asActor(actor, async (db) => {
      const [c] = await db.select().from(certificates).where(eq(certificates.id, certificateId));
      if (!c || !["active", "expired"].includes(c.status) || !c.validUntil) throw new UserError("Sertifikat ini tidak memerlukan perpanjangan.");
      if (c.validUntil > addDays(today(), 90)) throw new UserError("Perpanjangan dapat diajukan mulai 90 hari sebelum masa berlaku berakhir.");
      await db.insert(certificateRenewals).values({ certificateId, statement, requestedBy: actor.userId });
      await audit(db, actor, "renewal.request", "certificates", certificateId);
    });
    revalidatePath("/portal", "layout");
    return { ok: "Permintaan perpanjangan terkirim." };
  });
}
export async function createTicket(_: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await me(), certificateId = str(form, "certificateId") || null;
    await limitOrThrow("ticket", actor.userId, 10, 3600);
    if (certificateId) { const [c] = await asActor(actor, (db) => db.select({ id: certificates.id }).from(certificates).where(eq(certificates.id, certificateId))); if (!c) throw new UserError("Sertifikat tidak ditemukan."); }
    if (["name_correction", "reissue"].includes(str(form, "kind")) && !certificateId) throw new UserError("Pilih sertifikat yang perlu dikoreksi.");
    const t = await asSystem((db) => openTicket(db, actor, { kind: str(form, "kind"), subject: str(form, "subject"), description: str(form, "description"), participantId: actor.pid, certificateId }), actor.userId);
    revalidatePath("/portal/layanan");
    return { ok: `Permintaan terkirim dengan nomor ${t.no}.` };
  });
}
export async function rateTicket(id: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await me(), n = Number(form.get("satisfaction"));
    if (!Number.isInteger(n) || n < 1 || n > 5) throw new UserError("Pilih nilai 1 sampai 5.");
    const [t] = await asActor(actor, (db) => db.select().from(serviceTickets).where(eq(serviceTickets.id, id)));
    if (!t || !t.resolvedAt || t.satisfaction) throw new UserError("Tiket ini tidak dapat dinilai.");
    await asSystem((db) => db.update(serviceTickets).set({ satisfaction: n }).where(eq(serviceTickets.id, id)));
    revalidatePath("/portal/layanan");
    return { ok: "Terima kasih atas penilaian Anda." };
  });
}
export async function requestPrivacy(_: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await me(), kind = str(form, "privacyKind");
    if (!["access", "correction", "deletion", "withdrawal"].includes(kind)) throw new UserError("Pilih jenis permintaan.");
    await limitOrThrow("privacy", actor.userId, 5, 86_400);
    await asActor(actor, async (db) => { await db.insert(privacyRequests).values({ participantId: actor.pid, kind, description: str(form, "privacyText").slice(0, 2000) || null, dueOn: addDays(today(), 3), createdBy: actor.userId }); await audit(db, actor, "privacy.request", "participants", actor.pid, { kind }); });
    revalidatePath("/portal/layanan");
    return { ok: "Permintaan diterima. Petugas pelindungan data akan menghubungi Anda." };
  });
}
export async function saveProfile(_: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await me(), phone = str(form, "phone"), url = str(form, "linkedinUrl");
    if (phone && !/^[0-9+() -]{8,20}$/.test(phone)) throw new UserError("Nomor telepon tidak valid.");
    if (url && !/^https:\/\/([a-z]+\.)?linkedin\.com\//.test(url)) throw new UserError("Isi alamat profil LinkedIn yang diawali https://.");
    await asActor(actor, async (db) => {
      await db.update(participants).set({ phone: phone || null, institution: str(form, "institution").slice(0, 160) || null, position: str(form, "position").slice(0, 120) || null, updatedAt: new Date() }).where(eq(participants.id, actor.pid));
      const p = { professionalSummary: str(form, "professionalSummary").slice(0, 2000) || null, education: str(form, "education").slice(0, 300) || null, linkedinUrl: url || null, updatedAt: new Date() };
      await db.insert(participantProfiles).values({ participantId: actor.pid, ...p }).onConflictDoUpdate({ target: participantProfiles.participantId, set: p });
      await audit(db, actor, "participant.profile", "participants", actor.pid);
    });
    revalidatePath("/portal/profil");
    return { ok: "Profil tersimpan." };
  });
}
export async function setMarketing(granted: boolean): Promise<FormState> {
  return attempt(async () => {
    const actor = await me();
    await asActor(actor, async (db) => { await db.insert(participantConsents).values({ participantId: actor.pid, purpose: "program_information", policyVersion: POLICY_VERSION, granted, channel: "portal", recordedBy: actor.userId }); await audit(db, actor, "participant.consent", "participants", actor.pid, { granted }); });
    revalidatePath("/portal/profil");
    return { ok: granted ? "Persetujuan tersimpan." : "Persetujuan ditarik." };
  });
}
export async function begin(examId: string): Promise<FormState> {
  return attempt(async () => { const actor = await me(); const id = await asSystem((db) => startAttempt(db, actor, actor.pid, examId), actor.userId); redirect(`/portal/ujian/${id}`); });
}
export async function autosave(attemptId: string, answers: Record<string, string>): Promise<FormState> {
  return attempt(async () => { const actor = await me(); await asSystem((db) => saveAnswers(db, actor.pid, attemptId, answers), actor.userId); return { ok: "Tersimpan" }; });
}
export async function finish(attemptId: string, answers: Record<string, string>): Promise<FormState> {
  return attempt(async () => {
    const actor = await me();
    await asSystem(async (db) => { await saveAnswers(db, actor.pid, attemptId, answers).catch((e) => { if (!(e instanceof UserError)) throw e; }); await submitAttempt(db, actor, actor.pid, attemptId); }, actor.userId);
    revalidatePath("/portal", "layout");
    return { ok: "Ujian dikumpulkan." };
  });
}
