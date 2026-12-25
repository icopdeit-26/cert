import "server-only";
import { randomInt } from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { assessmentResults, enrollments, examinationAttempts, examinations, questions, trainingBatches, type AttemptQuestion } from "@/db/schema";
import { audit } from "./audit";
import type { Actor } from "./auth";
import { UserError } from "./errors";

type Who = Pick<Actor, "userId" | "name">;
const GRACE_MS = 30_000;
function shuffle<T>(items: T[]): T[] { const a = [...items]; for (let i = a.length - 1; i > 0; i--) { const j = randomInt(i + 1); [a[i], a[j]] = [a[j]!, a[i]!]; } return a; }

/** Dijalankan sebagai sistem; kepemilikan diperiksa lewat participantId dari sesi login. */
export async function startAttempt(db: Db, who: Who, participantId: string, examId: string) {
  const [exam] = await db.select().from(examinations).where(and(eq(examinations.id, examId), isNull(examinations.deletedAt)));
  if (!exam) throw new UserError("Ujian tidak ditemukan.");
  const [mine] = await db.select({ e: enrollments, batch: trainingBatches.status }).from(enrollments).innerJoin(trainingBatches, eq(trainingBatches.id, enrollments.batchId)).where(and(eq(enrollments.batchId, exam.batchId), eq(enrollments.participantId, participantId), eq(enrollments.status, "confirmed"))).for("update", { of: enrollments });
  if (!mine || mine.batch === "closed") throw new UserError("Ujian ini tidak tersedia untuk Anda.");
  const attempts = await db.select().from(examinationAttempts).where(and(eq(examinationAttempts.examinationId, examId), eq(examinationAttempts.enrollmentId, mine.e.id))).orderBy(examinationAttempts.attemptNo);
  const open = attempts.find((a) => a.status === "in_progress" && a.expiresAt > new Date());
  if (open) return open.id;
  for (const a of attempts.filter((x) => x.status === "in_progress")) await grade(db, who, a.id);
  const now = new Date();
  if (now < exam.opensAt || now > exam.closesAt) throw new UserError("Ujian belum dibuka atau sudah ditutup.");
  if (attempts.length >= exam.maxAttempts) throw new UserError("Kesempatan ujian Anda sudah habis.");
  const bank = await db.select().from(questions).where(and(eq(questions.bankId, exam.bankId), isNull(questions.deletedAt)));
  if (bank.length < exam.questionCount) throw new UserError("Bank soal belum lengkap. Hubungi penyelenggara.");
  const set: AttemptQuestion[] = shuffle(bank).slice(0, exam.questionCount).map((q) => ({ id: q.id, kind: q.kind, prompt: q.prompt, points: q.points, key: q.kind === "choice" ? (q.answerKey ?? "").trim() : null, options: q.kind === "choice" ? shuffle((q.options ?? "").split("\n").map((o) => o.trim()).filter(Boolean)) : [] }));
  const expiresAt = new Date(Math.min(now.getTime() + exam.durationMinutes * 60_000, exam.closesAt.getTime()));
  const [a] = await db.insert(examinationAttempts).values({ examinationId: examId, enrollmentId: mine.e.id, attemptNo: attempts.length + 1, questionSet: set, expiresAt }).returning({ id: examinationAttempts.id });
  await audit(db, who, "exam.start", "examination_attempts", a!.id, { attempt: attempts.length + 1 });
  return a!.id;
}
async function own(db: Db, participantId: string, attemptId: string) {
  const [row] = await db.select({ a: examinationAttempts }).from(examinationAttempts).innerJoin(enrollments, eq(enrollments.id, examinationAttempts.enrollmentId)).where(and(eq(examinationAttempts.id, attemptId), eq(enrollments.participantId, participantId))).for("update", { of: examinationAttempts });
  if (!row) throw new UserError("Ujian tidak ditemukan.");
  return row.a;
}
export async function saveAnswers(db: Db, participantId: string, attemptId: string, answers: Record<string, string>) {
  const a = await own(db, participantId, attemptId);
  if (a.status !== "in_progress" || a.expiresAt.getTime() + GRACE_MS < Date.now()) throw new UserError("Waktu ujian sudah berakhir.");
  const known = new Map(a.questionSet.map((q) => [q.id, q])), next = { ...a.answers };
  for (const [id, v] of Object.entries(answers)) { const q = known.get(id); if (q && (q.kind !== "choice" || v === "" || q.options.includes(v))) next[id] = v.slice(0, 8000); }
  await db.update(examinationAttempts).set({ answers: next }).where(eq(examinationAttempts.id, attemptId));
}
export async function submitAttempt(db: Db, who: Who, participantId: string, attemptId: string) {
  const a = await own(db, participantId, attemptId);
  if (a.status !== "in_progress") throw new UserError("Ujian sudah dikumpulkan.");
  return grade(db, who, attemptId);
}
/** Pilihan ganda dinilai otomatis. Ujian yang memuat esai menunggu penilaian pengajar. */
export async function grade(db: Db, who: Who, attemptId: string, manual?: Record<string, number>) {
  const [row] = await db.select({ a: examinationAttempts, x: examinations, status: trainingBatches.status }).from(examinationAttempts).innerJoin(examinations, eq(examinations.id, examinationAttempts.examinationId)).innerJoin(trainingBatches, eq(trainingBatches.id, examinations.batchId)).where(eq(examinationAttempts.id, attemptId));
  if (!row) throw new UserError("Ujian tidak ditemukan.");
  if (row.status === "closed") throw new UserError("Kelas sudah ditutup, jadi nilai tidak dapat diubah.");
  const { a, x } = row, written = a.questionSet.filter((q) => q.kind !== "choice");
  if (written.length && !manual) { await db.update(examinationAttempts).set({ status: "needs_grading", submittedAt: a.submittedAt ?? new Date() }).where(eq(examinationAttempts.id, attemptId)); await audit(db, who, "exam.submit", "examination_attempts", attemptId); return { score: null, passed: null }; }
  const total = a.questionSet.reduce((n, q) => n + q.points, 0);
  const got = a.questionSet.reduce((n, q) => { if (q.kind === "choice") return n + (q.key !== null && a.answers[q.id] === q.key ? q.points : 0); const v = manual![q.id]; if (v === undefined || !Number.isFinite(v) || v < 0 || v > q.points) throw new UserError(`Isi nilai setiap jawaban uraian antara 0 dan bobotnya.`); return n + v; }, 0);
  const score = Math.round((got / total) * 10_000) / 100;
  await db.update(examinationAttempts).set({ status: "graded", score, submittedAt: a.submittedAt ?? new Date() }).where(eq(examinationAttempts.id, attemptId));
  // Nilai terbaik dari seluruh percobaan yang dipakai untuk kelayakan.
  await db.insert(assessmentResults).values({ enrollmentId: a.enrollmentId, kind: x.kind, score, source: "exam", attemptId, gradedBy: who.userId })
    .onConflictDoUpdate({ target: [assessmentResults.enrollmentId, assessmentResults.kind], set: { score, source: "exam", attemptId, gradedBy: who.userId, updatedAt: new Date() }, setWhere: sql`${assessmentResults.score} < ${score}` });
  await audit(db, who, manual ? "exam.grade" : "exam.submit", "examination_attempts", attemptId, { score });
  return { score, passed: score >= x.passingGrade };
}
