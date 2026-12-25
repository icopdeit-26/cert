"use server";
import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { competencyAssessments, enrollments, participants, trainingBatches } from "@/db/schema";
import { attempt, str, type FormState } from "@/lib/action";
import { audit } from "@/lib/audit";
import { asActor, requirePerm } from "@/lib/auth";
import { submitBatch } from "@/lib/certification";
import { UserError } from "@/lib/errors";
import { closeBatch, createAttendanceToken, decideEnrollment, enroll, recordAttendance, replaceParticipant, saveResults, validateAttendance, type AttendanceStatus } from "@/lib/training";

const done = (id: string) => revalidatePath(`/app/kelas/${id}`);
export async function addParticipant(batchId: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await requirePerm("enrollments.write");
    const row = await asActor(actor, async (db) => {
      const key = str(form, "participant");
      const [p] = await db.select().from(participants).where(and(sql`${participants.deletedAt} is null`, sql`(lower(${participants.email}) = ${key.toLowerCase()} or upper(${participants.participantNo}) = ${key.toUpperCase()})`));
      if (!p) throw new UserError("Peserta dengan email atau nomor itu tidak ditemukan.");
      return enroll(db, actor, { batchId, participantId: p.id, channel: "admin" });
    });
    done(batchId);
    return { ok: row.status === "waitlisted" ? "Kelas penuh. Peserta masuk daftar tunggu." : "Peserta didaftarkan dan menunggu keputusan." };
  });
}
export async function decideMany(batchId: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await requirePerm("enrollments.approve");
    const ids = form.getAll("ids").map(String), to = str(form, "decision");
    if (!ids.length) throw new UserError("Pilih minimal satu peserta.");
    if (to !== "confirmed" && to !== "rejected" && to !== "cancelled") throw new UserError("Keputusan tidak dikenal.");
    await asActor(actor, async (db) => { for (const id of ids) await decideEnrollment(db, actor, id, to, str(form, "reason") || null); });
    done(batchId);
    return { ok: `${ids.length} pendaftaran diperbarui.` };
  });
}
export async function replace(batchId: string, enrollmentId: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await requirePerm("enrollments.approve"), key = str(form, "participant");
    await asActor(actor, async (db) => {
      const [p] = await db.select().from(participants).where(and(sql`${participants.deletedAt} is null`, sql`(lower(${participants.email}) = ${key.toLowerCase()} or upper(${participants.participantNo}) = ${key.toUpperCase()})`));
      if (!p) throw new UserError("Peserta pengganti dengan email atau nomor itu tidak ditemukan.");
      await replaceParticipant(db, actor, enrollmentId, p.id, str(form, "reason"));
    });
    done(batchId);
    return { ok: "Peserta digantikan dan penggantinya sudah dikonfirmasi." };
  });
}
export async function setPayment(batchId: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await requirePerm("commercial.write");
    const ids = form.getAll("ids").map(String);
    if (!ids.length) throw new UserError("Pilih minimal satu peserta.");
    await asActor(actor, async (db) => { for (const id of ids) { await db.update(enrollments).set({ paymentStatus: "cleared", updatedAt: new Date() }).where(and(eq(enrollments.id, id), eq(enrollments.batchId, batchId))); await audit(db, actor, "enrollment.payment_cleared", "enrollments", id); } });
    done(batchId);
    return { ok: `Pembayaran ${ids.length} peserta ditandai lunas atau dijamin.` };
  });
}
export async function saveAttendance(batchId: string, sessionId: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await requirePerm("attendance.write");
    const marks: Record<string, AttendanceStatus> = {};
    for (const [k, v] of form) if (k.startsWith("s:") && ["present", "late", "excused", "absent"].includes(String(v))) marks[k.slice(2)] = String(v) as AttendanceStatus;
    const n = await asActor(actor, (db) => recordAttendance(db, actor, sessionId, marks));
    done(batchId);
    return { ok: `Kehadiran ${n} peserta tersimpan.` };
  });
}
export async function toggleValidation(batchId: string, sessionId: string, validate: boolean): Promise<FormState> {
  return attempt(async () => {
    const actor = await requirePerm("attendance.write");
    await asActor(actor, (db) => validateAttendance(db, actor, sessionId, validate));
    done(batchId);
    return { ok: validate ? "Kehadiran sesi divalidasi." : "Validasi dibuka kembali." };
  });
}
export async function openQr(sessionId: string, purpose: "check_in" | "check_out"): Promise<{ token: string; expiresAt: string } | { error: string }> {
  let out: { token: string; expiresAt: Date } | null = null;
  const r = await attempt(async () => { const actor = await requirePerm("attendance.write"); out = await asActor(actor, (db) => createAttendanceToken(db, actor, sessionId, purpose)); });
  const value = out as { token: string; expiresAt: Date } | null;
  return value ? { token: value.token, expiresAt: value.expiresAt.toISOString() } : { error: r.error ?? "QR tidak dapat dibuat." };
}
export async function saveScores(batchId: string, kind: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await requirePerm("assessments.write");
    const scores: Record<string, number | null> = {};
    for (const [k, v] of form) if (k.startsWith("n:")) { const t = String(v).trim().replace(",", "."); scores[k.slice(2)] = t === "" ? null : Number(t); }
    const n = await asActor(actor, (db) => saveResults(db, actor, batchId, kind, scores));
    done(batchId);
    return { ok: `${n} nilai tersimpan.` };
  });
}
export async function decideCompetency(batchId: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await requirePerm("competency.decide");
    const enrollmentId = str(form, "enrollmentId"), decision = str(form, "decision"), evidence = str(form, "evidence");
    if (!["competent", "not_yet"].includes(decision)) throw new UserError("Pilih keputusan asesmen.");
    if (evidence.length < 20) throw new UserError("Uraikan bukti kompetensi minimal 20 karakter.");
    await asActor(actor, async (db) => {
      const [e] = await db.select({ status: trainingBatches.status }).from(enrollments).innerJoin(trainingBatches, eq(trainingBatches.id, enrollments.batchId)).where(and(eq(enrollments.id, enrollmentId), eq(enrollments.batchId, batchId)));
      if (!e) throw new UserError("Peserta tidak ditemukan di kelas ini.");
      const [prior] = await db.select().from(competencyAssessments).where(eq(competencyAssessments.enrollmentId, enrollmentId));
      if (prior && prior.appealStatus !== "under_review") throw new UserError("Keputusan sudah final. Perubahan hanya melalui banding.");
      const values = { evidence, decision, notes: str(form, "notes") || null, assessorUserId: actor.userId, decidedAt: new Date() };
      if (prior) await db.update(competencyAssessments).set({ ...values, appealStatus: decision === prior.decision ? "upheld" : "overturned" }).where(eq(competencyAssessments.id, prior.id));
      else await db.insert(competencyAssessments).values({ enrollmentId, ...values });
      await audit(db, actor, "competency.decide", "enrollments", enrollmentId, { decision, appeal: Boolean(prior) });
    });
    done(batchId);
    return { ok: "Keputusan asesmen tersimpan." };
  });
}
const CHECKLIST = ["instruktur", "ruang", "materi", "undangan", "perangkat", "konsumsi"];
export async function savePreparation(batchId: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await requirePerm("batches.write");
    const preparation = Object.fromEntries(CHECKLIST.map((k) => [k, form.get(k) === "on"]));
    await asActor(actor, async (db) => {
      const r = await db.update(trainingBatches).set({ preparation, updatedAt: new Date() }).where(and(eq(trainingBatches.id, batchId), sql`${trainingBatches.status} not in ('closed','cancelled')`)).returning({ id: trainingBatches.id });
      if (!r.length) throw new UserError("Kelas sudah ditutup atau dibatalkan.");
      await audit(db, actor, "batch.preparation", "training_batches", batchId, preparation);
    });
    done(batchId);
    return { ok: "Checklist persiapan tersimpan." };
  });
}
export async function close(batchId: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await requirePerm("batches.write");
    const n = await asActor(actor, (db) => closeBatch(db, actor, batchId, str(form, "reason")));
    revalidatePath("/app", "layout");
    return { ok: `Kelas ditutup. Riwayat belajar ${n} peserta sudah dibuat.` };
  });
}
export async function submitCertificates(batchId: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await requirePerm("certification.submit");
    const n = await asActor(actor, (db) => submitBatch(db, actor, batchId, form.getAll("ids").map(String)));
    revalidatePath("/app", "layout");
    return { ok: `${n} peserta diajukan dan menunggu pemeriksaan.` };
  });
}
