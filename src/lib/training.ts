import "server-only";
import { and, count, eq, gt, inArray, isNull, lt, ne, or, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import {
  attendanceRecords, attendanceTokens, assessmentResults, cpdRecords, eligibilityRules, enrollmentApprovals, enrollments, instructorAvailability, instructors, learningHistories,
  participants, trainingBatches, trainingPrograms, trainingSessions, trainingVenues,
} from "@/db/schema";
import { audit } from "./audit";
import type { Actor } from "./auth";
import { randomToken, sha256 } from "./crypto";
import { UserError } from "./errors";
import { env } from "./env";
import { fmtDateShort, fmtRange, fmtDateTime, today } from "./labels";
import { nextNumber } from "./numbering";
import { queueEmail } from "./notify";

type Who = Pick<Actor, "userId" | "name">;
export const LIVE = ["pending", "waitlisted", "confirmed", "completed"];
const attended = sql<number>`count(*) filter (where ${attendanceRecords.status} in ('present','late'))`;

/** Bentrok instruktur dan ruang dihitung dari sesi yang waktunya beririsan. */
export async function scheduleConflicts(db: Db, s: { id: string | null; batchId: string; startsAt: Date; endsAt: Date; instructorId: string | null; venueId: string | null }) {
  const [batch] = await db.select().from(trainingBatches).where(eq(trainingBatches.id, s.batchId));
  const instructorId = s.instructorId ?? batch?.instructorId ?? null;
  const venueId = s.venueId ?? batch?.venueId ?? null;
  const found: string[] = [];
  if (!instructorId && !venueId) return found;
  const who = sql`coalesce(${trainingSessions.instructorId}, ${trainingBatches.instructorId})`;
  const where = sql`coalesce(${trainingSessions.venueId}, ${trainingBatches.venueId})`;
  const clashes = await db.select({ no: trainingBatches.batchNo, topic: trainingSessions.topic, startsAt: trainingSessions.startsAt, who: sql<string | null>`${who}`, where: sql<string | null>`${where}`, kind: trainingVenues.kind })
    .from(trainingSessions).innerJoin(trainingBatches, eq(trainingBatches.id, trainingSessions.batchId)).leftJoin(trainingVenues, sql`${trainingVenues.id} = ${where}`)
    .where(and(isNull(trainingSessions.deletedAt), isNull(trainingBatches.deletedAt), ne(trainingBatches.status, "cancelled"), lt(trainingSessions.startsAt, s.endsAt), gt(trainingSessions.endsAt, s.startsAt), s.id ? ne(trainingSessions.id, s.id) : undefined,
      or(instructorId ? sql`${who} = ${instructorId}` : undefined, venueId ? sql`${where} = ${venueId}` : undefined)));
  for (const c of clashes) {
    if (instructorId && c.who === instructorId) found.push(`Instruktur sudah mengajar di ${c.no} pada ${fmtDateTime(c.startsAt)}.`);
    if (venueId && c.where === venueId && c.kind !== "online_room") found.push(`Ruang sudah dipakai ${c.no} pada ${fmtDateTime(c.startsAt)}.`);
  }
  if (instructorId) {
    const from = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(s.startsAt), to = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(s.endsAt);
    const away = await db.select({ name: instructors.name, a: instructorAvailability.startsOn, b: instructorAvailability.endsOn }).from(instructorAvailability).innerJoin(instructors, eq(instructors.id, instructorAvailability.instructorId))
      .where(and(eq(instructorAvailability.instructorId, instructorId), eq(instructorAvailability.availability, "unavailable"), isNull(instructorAvailability.deletedAt), sql`${instructorAvailability.startsOn} <= ${to} and ${instructorAvailability.endsOn} >= ${from}`));
    for (const x of away) found.push(`${x.name} tidak tersedia pada ${fmtRange(x.a, x.b)}.`);
  }
  return found;
}

/** Dijalankan dengan cakupan staf atau sistem. Pemanggil dari portal memeriksa kepemilikan lewat cakupannya sendiri lebih dulu. */
export async function enroll(db: Db, who: Who, input: { batchId: string; participantId: string; channel: string; clientId?: string | null }) {
  // Kunci baris kelas menahan pendaftaran serentak agar kapasitas tidak terlampaui.
  const [batch] = await db.select().from(trainingBatches).where(and(eq(trainingBatches.id, input.batchId), isNull(trainingBatches.deletedAt))).for("update");
  if (!batch) throw new UserError("Kelas tidak ditemukan.");
  if (["closed", "cancelled"].includes(batch.status)) throw new UserError("Kelas sudah ditutup atau dibatalkan.");
  if (input.channel !== "admin" && input.channel !== "import" && (!batch.registrationOpen || batch.startsOn < today())) throw new UserError("Pendaftaran kelas ini tidak dibuka.");
  const [person] = await db.select().from(participants).where(and(eq(participants.id, input.participantId), isNull(participants.deletedAt)));
  if (!person || person.status !== "active") throw new UserError("Peserta tidak ditemukan atau tidak aktif.");
  if (batch.trainingType === "corporate" && (!batch.clientId || (person.clientId !== batch.clientId))) throw new UserError("Kelas korporat hanya untuk peserta dari perusahaan tersebut.");
  const [taken] = await db.select({ n: count() }).from(enrollments).where(and(eq(enrollments.batchId, batch.id), inArray(enrollments.status, ["pending", "confirmed", "completed"])));
  const full = taken!.n >= batch.capacity;
  const [row] = await db.insert(enrollments).values({ registrationNo: await nextNumber(db, "registration"), batchId: batch.id, participantId: person.id, clientId: input.clientId ?? person.clientId, channel: input.channel, status: full ? "waitlisted" : "pending", createdBy: who.userId }).returning();
  await audit(db, who, "enrollment.create", "enrollments", row!.id, { batch: batch.batchNo, channel: input.channel, status: row!.status });
  return row!;
}
const TRANSITIONS: Record<string, string[]> = { pending: ["confirmed", "rejected", "cancelled"], waitlisted: ["confirmed", "rejected", "cancelled"], confirmed: ["cancelled", "replaced"] };
export async function decideEnrollment(db: Db, who: Who, id: string, to: "confirmed" | "rejected" | "cancelled", reason: string | null) {
  const [row] = await db.select().from(enrollments).where(eq(enrollments.id, id)).for("update");
  if (!row || !TRANSITIONS[row.status]?.includes(to)) throw new UserError("Status pendaftaran sudah berubah. Muat ulang halaman.");
  if (to !== "confirmed" && (reason ?? "").length < 10) throw new UserError("Tulis alasan minimal 10 karakter.");
  const [batch] = await db.select({ batch: trainingBatches, program: trainingPrograms }).from(trainingBatches).innerJoin(trainingPrograms, eq(trainingPrograms.id, trainingBatches.programId)).where(eq(trainingBatches.id, row.batchId)).for("update", { of: trainingBatches });
  if (["closed", "cancelled"].includes(batch!.batch.status)) throw new UserError("Kelas sudah ditutup atau dibatalkan.");
  if (to === "confirmed") {
    const [seats] = await db.select({ n: count() }).from(enrollments).where(and(eq(enrollments.batchId, row.batchId), eq(enrollments.status, "confirmed")));
    if (seats!.n >= batch!.batch.capacity) throw new UserError("Kapasitas kelas sudah penuh. Naikkan kapasitas atau batalkan peserta lain.");
  }
  await db.update(enrollments).set({ status: to, version: sql`${enrollments.version} + 1`, updatedAt: new Date() }).where(eq(enrollments.id, id));
  await db.insert(enrollmentApprovals).values({ enrollmentId: id, fromStatus: row.status, toStatus: to, reason, decidedBy: who.userId });
  await audit(db, who, `enrollment.${to}`, "enrollments", id, reason ? { reason } : {});
  const [person] = await db.select().from(participants).where(eq(participants.id, row.participantId));
  await queueEmail(db, { template: `enrollment.${to}`, to: person!.email, participantId: person!.id, key: `enrollment:${id}:${to}`, vars: { nama: person!.fullName, program: batch!.batch.title ?? batch!.program.title, jadwal: fmtRange(batch!.batch.startsOn, batch!.batch.endsOn), nomor: row.registrationNo, alasan: reason ?? "", tautan: `${env.appUrl()}/portal` } });
}

/** Mengganti peserta terkonfirmasi tanpa membuka kursi untuk orang lain. Hanya sebelum kehadirannya tercatat. */
export async function replaceParticipant(db: Db, who: Who, enrollmentId: string, participantId: string, reason: string) {
  if (reason.length < 10) throw new UserError("Tulis alasan minimal 10 karakter.");
  const [old] = await db.select().from(enrollments).where(eq(enrollments.id, enrollmentId)).for("update");
  if (!old || old.status !== "confirmed") throw new UserError("Hanya peserta terkonfirmasi yang dapat digantikan.");
  const [seen] = await db.select({ n: count() }).from(attendanceRecords).where(eq(attendanceRecords.enrollmentId, enrollmentId));
  if (seen!.n) throw new UserError("Peserta sudah memiliki catatan kehadiran, jadi tidak dapat digantikan.");
  await db.update(enrollments).set({ status: "replaced", version: sql`${enrollments.version} + 1`, updatedAt: new Date() }).where(eq(enrollments.id, enrollmentId));
  await db.insert(enrollmentApprovals).values({ enrollmentId, fromStatus: "confirmed", toStatus: "replaced", reason, decidedBy: who.userId });
  const fresh = await enroll(db, who, { batchId: old.batchId, participantId, channel: "admin", clientId: old.clientId });
  if (fresh.status === "waitlisted") await db.update(enrollments).set({ status: "pending" }).where(eq(enrollments.id, fresh.id));
  await decideEnrollment(db, who, fresh.id, "confirmed", null);
  await db.update(enrollments).set({ replacedById: fresh.id, paymentStatus: old.paymentStatus }).where(eq(enrollments.id, enrollmentId));
  await db.update(enrollments).set({ paymentStatus: old.paymentStatus }).where(eq(enrollments.id, fresh.id));
  await audit(db, who, "enrollment.replace", "enrollments", enrollmentId, { replacement: fresh.id, reason });
  return fresh.id;
}
/** Peserta terkonfirmasi diberi tahu bila jadwal sesi yang belum lewat berubah. */
export async function notifyScheduleChange(db: Db, sessionId: string, before: { startsAt: Date; endsAt: Date }, version: number) {
  const [r] = await db.select({ s: trainingSessions, b: trainingBatches, g: trainingPrograms.title }).from(trainingSessions).innerJoin(trainingBatches, eq(trainingBatches.id, trainingSessions.batchId)).innerJoin(trainingPrograms, eq(trainingPrograms.id, trainingBatches.programId)).where(eq(trainingSessions.id, sessionId));
  if (!r || (r.s.startsAt.getTime() === before.startsAt.getTime() && r.s.endsAt.getTime() === before.endsAt.getTime()) || r.s.endsAt < new Date()) return 0;
  const people = await db.select({ id: enrollments.id, p: participants }).from(enrollments).innerJoin(participants, eq(participants.id, enrollments.participantId)).where(and(eq(enrollments.batchId, r.b.id), eq(enrollments.status, "confirmed")));
  for (const { id, p } of people) await queueEmail(db, { template: "training.rescheduled", to: p.email, participantId: p.id, key: `reschedule:${sessionId}:${version}:${id}`, vars: { nama: p.fullName, program: r.b.title ?? r.g, topik: r.s.topic, lama: fmtDateTime(before.startsAt), baru: fmtDateTime(r.s.startsAt), tautan: `${env.appUrl()}/portal/pelatihan/${id}` } });
  return people.length;
}

export type AttendanceStatus = "present" | "late" | "excused" | "absent";
export async function recordAttendance(db: Db, who: Who, sessionId: string, marks: Record<string, AttendanceStatus>) {
  const [session] = await db.select().from(trainingSessions).where(and(eq(trainingSessions.id, sessionId), isNull(trainingSessions.deletedAt)));
  if (!session) throw new UserError("Sesi tidak ditemukan.");
  if (session.attendanceValidatedAt) throw new UserError("Kehadiran sesi ini sudah divalidasi. Buka validasi terlebih dahulu.");
  if (session.startsAt > new Date()) throw new UserError("Sesi belum dimulai, jadi kehadiran belum dapat dicatat.");
  const allowed = new Set((await db.select({ id: enrollments.id }).from(enrollments).where(and(eq(enrollments.batchId, session.batchId), inArray(enrollments.status, ["confirmed", "completed"])))).map((r) => r.id));
  const rows = Object.entries(marks).filter(([id]) => allowed.has(id));
  for (const [enrollmentId, status] of rows) {
    const present = status === "present" || status === "late";
    await db.insert(attendanceRecords).values({ sessionId, enrollmentId, status, method: "manual", recordedBy: who.userId, checkInAt: present ? new Date() : null })
      .onConflictDoUpdate({ target: [attendanceRecords.sessionId, attendanceRecords.enrollmentId], set: { status, recordedBy: who.userId, updatedAt: new Date() }, setWhere: ne(attendanceRecords.status, status) });
  }
  await audit(db, who, "attendance.record", "training_sessions", sessionId, { count: rows.length });
  return rows.length;
}
export async function validateAttendance(db: Db, who: Who, sessionId: string, validate: boolean) {
  const [session] = await db.select().from(trainingSessions).where(eq(trainingSessions.id, sessionId)).for("update");
  if (!session) throw new UserError("Sesi tidak ditemukan.");
  const [batch] = await db.select().from(trainingBatches).where(eq(trainingBatches.id, session.batchId));
  if (batch!.status === "closed") throw new UserError("Kelas sudah ditutup, jadi kehadiran tidak dapat diubah.");
  if (validate) {
    const [total] = await db.select({ n: count() }).from(enrollments).where(and(eq(enrollments.batchId, session.batchId), eq(enrollments.status, "confirmed")));
    const [marked] = await db.select({ n: count() }).from(attendanceRecords).innerJoin(enrollments, eq(enrollments.id, attendanceRecords.enrollmentId)).where(and(eq(attendanceRecords.sessionId, sessionId), eq(enrollments.status, "confirmed")));
    if (!total!.n || marked!.n < total!.n) throw new UserError(`Masih ada ${total!.n - marked!.n} peserta tanpa catatan kehadiran.`);
  }
  await db.update(trainingSessions).set({ attendanceValidatedAt: validate ? new Date() : null, attendanceValidatedBy: validate ? who.userId : null }).where(eq(trainingSessions.id, sessionId));
  await audit(db, who, validate ? "attendance.validate" : "attendance.reopen", "training_sessions", sessionId);
}
/** Token QR absensi berlaku singkat dan hanya disimpan sebagai hash. */
export async function createAttendanceToken(db: Db, who: Who, sessionId: string, purpose: "check_in" | "check_out") {
  const [session] = await db.select().from(trainingSessions).where(and(eq(trainingSessions.id, sessionId), isNull(trainingSessions.deletedAt)));
  if (!session) throw new UserError("Sesi tidak ditemukan.");
  const now = Date.now();
  if (session.attendanceValidatedAt || now < session.startsAt.getTime() - 60 * 60_000 || now > session.endsAt.getTime() + 60 * 60_000) throw new UserError("QR absensi tersedia mulai 1 jam sebelum sampai 1 jam setelah sesi, selama kehadiran belum divalidasi.");
  const token = randomToken(24);
  const expiresAt = new Date(now + 5 * 60_000);
  await db.insert(attendanceTokens).values({ sessionId, purpose, tokenHash: sha256(token), expiresAt, createdBy: who.userId });
  await audit(db, who, "attendance.qr_open", "training_sessions", sessionId, { purpose });
  return { token, expiresAt };
}
/** Dijalankan sebagai sistem setelah identitas peserta dipastikan dari sesi loginnya. */
export async function checkInByToken(db: Db, who: Who, participantId: string, token: string) {
  const [row] = await db.select({ t: attendanceTokens, s: trainingSessions }).from(attendanceTokens).innerJoin(trainingSessions, eq(trainingSessions.id, attendanceTokens.sessionId)).where(eq(attendanceTokens.tokenHash, sha256(token)));
  if (!row || row.t.expiresAt < new Date() || row.s.attendanceValidatedAt || row.s.deletedAt) throw new UserError("QR absensi sudah kedaluwarsa. Pindai QR terbaru di layar kelas.");
  const [mine] = await db.select().from(enrollments).where(and(eq(enrollments.batchId, row.s.batchId), eq(enrollments.participantId, participantId), eq(enrollments.status, "confirmed")));
  if (!mine) throw new UserError("Anda tidak terdaftar sebagai peserta terkonfirmasi di kelas ini.");
  const now = new Date();
  if (row.t.purpose === "check_out") {
    const done = await db.update(attendanceRecords).set({ checkOutAt: now, updatedAt: now }).where(and(eq(attendanceRecords.sessionId, row.s.id), eq(attendanceRecords.enrollmentId, mine.id))).returning({ id: attendanceRecords.id });
    if (!done.length) throw new UserError("Anda belum melakukan check-in pada sesi ini.");
  } else {
    const status = now.getTime() > row.s.startsAt.getTime() + 15 * 60_000 ? "late" : "present";
    await db.insert(attendanceRecords).values({ sessionId: row.s.id, enrollmentId: mine.id, status, method: "qr", checkInAt: now, recordedBy: who.userId }).onConflictDoNothing();
  }
  await audit(db, who, `attendance.${row.t.purpose}`, "enrollments", mine.id, { session: row.s.id });
  return { topic: row.s.topic, purpose: row.t.purpose };
}
/** Persentase dihitung terhadap seluruh sesi kelas; sesi tanpa catatan dianggap tidak hadir. */
export async function attendanceRates(db: Db, batchId: string): Promise<Map<string, number>> {
  const [sessions] = await db.select({ n: count() }).from(trainingSessions).where(and(eq(trainingSessions.batchId, batchId), isNull(trainingSessions.deletedAt)));
  const rows = await db.select({ id: enrollments.id, present: attended }).from(enrollments).leftJoin(attendanceRecords, and(eq(attendanceRecords.enrollmentId, enrollments.id), sql`exists (select 1 from training_sessions s where s.id = ${attendanceRecords.sessionId} and s.deleted_at is null)`))
    .where(eq(enrollments.batchId, batchId)).groupBy(enrollments.id);
  return new Map(rows.map((r) => [r.id, sessions!.n ? Math.round((Number(r.present) / sessions!.n) * 10_000) / 100 : 0]));
}

const KINDS = ["pre", "post", "quiz", "practical", "case", "final"];
export async function saveResults(db: Db, who: Who, batchId: string, kind: string, scores: Record<string, number | null>) {
  if (!KINDS.includes(kind)) throw new UserError("Jenis penilaian tidak dikenal.");
  const [batch] = await db.select().from(trainingBatches).where(eq(trainingBatches.id, batchId));
  if (!batch) throw new UserError("Kelas tidak ditemukan.");
  if (batch.status === "closed") throw new UserError("Kelas sudah ditutup. Nilai tidak dapat diubah.");
  const allowed = new Set((await db.select({ id: enrollments.id }).from(enrollments).where(and(eq(enrollments.batchId, batchId), eq(enrollments.status, "confirmed")))).map((r) => r.id));
  let changed = 0;
  for (const [enrollmentId, score] of Object.entries(scores)) {
    if (!allowed.has(enrollmentId) || score === null) continue;
    if (!Number.isFinite(score) || score < 0 || score > 100) throw new UserError("Nilai harus antara 0 dan 100.");
    await db.insert(assessmentResults).values({ enrollmentId, kind, score, source: "manual", gradedBy: who.userId })
      .onConflictDoUpdate({ target: [assessmentResults.enrollmentId, assessmentResults.kind], set: { score, source: "manual", attemptId: null, gradedBy: who.userId, updatedAt: new Date() }, setWhere: ne(assessmentResults.score, score) });
    changed++;
  }
  await audit(db, who, "assessment.scores", "training_batches", batchId, { kind, count: changed });
  return changed;
}
/** Nilai akhir memakai ujian akhir; bila tidak ada, memakai post-test. */
export async function finalScores(db: Db, batchId: string): Promise<Map<string, number>> {
  const rows = await db.select({ id: assessmentResults.enrollmentId, kind: assessmentResults.kind, score: assessmentResults.score }).from(assessmentResults).innerJoin(enrollments, eq(enrollments.id, assessmentResults.enrollmentId)).where(and(eq(enrollments.batchId, batchId), inArray(assessmentResults.kind, ["final", "post"])));
  const out = new Map<string, number>();
  for (const r of rows.filter((x) => x.kind === "post")) out.set(r.id, r.score);
  for (const r of rows.filter((x) => x.kind === "final")) out.set(r.id, r.score);
  return out;
}

/** Menutup kelas mengunci kehadiran dan nilai, lalu menulis riwayat belajar setiap peserta. */
export async function closeBatch(db: Db, who: Who, batchId: string, minutes: string) {
  const [batch] = await db.select().from(trainingBatches).where(and(eq(trainingBatches.id, batchId), isNull(trainingBatches.deletedAt))).for("update");
  if (!batch || ["closed", "cancelled"].includes(batch.status)) throw new UserError("Kelas tidak dapat ditutup pada status ini.");
  if (minutes.length < 20) throw new UserError("Tulis berita acara pelaksanaan minimal 20 karakter.");
  const sessions = await db.select().from(trainingSessions).where(and(eq(trainingSessions.batchId, batchId), isNull(trainingSessions.deletedAt)));
  if (!sessions.length) throw new UserError("Kelas belum memiliki sesi.");
  if (sessions.some((s) => s.endsAt > new Date())) throw new UserError("Masih ada sesi yang belum selesai.");
  if (sessions.some((s) => !s.attendanceValidatedAt)) throw new UserError("Validasi kehadiran seluruh sesi sebelum menutup kelas.");
  const open = await db.select({ n: count() }).from(enrollments).where(and(eq(enrollments.batchId, batchId), inArray(enrollments.status, ["pending", "waitlisted"])));
  if (open[0]!.n) throw new UserError("Putuskan dulu seluruh pendaftaran yang masih menunggu.");
  const [program] = await db.select().from(trainingPrograms).where(eq(trainingPrograms.id, batch.programId));
  const rule = program!.schemeId ? (await db.select().from(eligibilityRules).where(and(eq(eligibilityRules.schemeId, program!.schemeId), eq(eligibilityRules.ruleType, "min_attendance"), isNull(eligibilityRules.deletedAt))))[0] : undefined;
  const threshold = rule?.threshold ?? 75;
  const rates = await attendanceRates(db, batchId);
  const scores = await finalScores(db, batchId);
  const rows = await db.select({ e: enrollments, p: participants }).from(enrollments).innerJoin(participants, eq(participants.id, enrollments.participantId)).where(and(eq(enrollments.batchId, batchId), eq(enrollments.status, "confirmed")));
  const title = batch.title ?? program!.title;
  for (const { e, p } of rows) {
    const rate = rates.get(e.id) ?? 0;
    const done = rate >= threshold;
    await db.update(enrollments).set({ status: "completed", version: sql`${enrollments.version} + 1`, updatedAt: new Date() }).where(eq(enrollments.id, e.id));
    await db.insert(enrollmentApprovals).values({ enrollmentId: e.id, fromStatus: "confirmed", toStatus: "completed", reason: "Kelas ditutup", decidedBy: who.userId });
    await db.insert(learningHistories).values({ participantId: p.id, enrollmentId: e.id, programTitle: title, provider: "RTI Institute", completedOn: batch.endsOn, hours: done ? program!.durationHours : Math.round(program!.durationHours * rate) / 100, attendanceRate: rate, finalScore: scores.get(e.id) ?? null, outcome: done ? "completed" : "not_completed" }).onConflictDoNothing();
    if (done && program!.cpdPoints > 0) await db.insert(cpdRecords).values({ participantId: p.id, activity: title, points: program!.cpdPoints, earnedOn: batch.endsOn, evidence: `Kelas ${batch.batchNo}`, enrollmentId: e.id, createdBy: who.userId }).onConflictDoNothing();
    await queueEmail(db, { template: "training.feedback", to: p.email, participantId: p.id, key: `feedback:${e.id}`, vars: { nama: p.fullName, program: title, tautan: `${env.appUrl()}/portal/pelatihan/${e.id}` } });
  }
  await db.update(trainingBatches).set({ status: "closed", closedAt: new Date(), minutes, registrationOpen: false, version: sql`${trainingBatches.version} + 1`, updatedAt: new Date() }).where(eq(trainingBatches.id, batchId));
  await audit(db, who, "batch.close", "training_batches", batchId, { batch: batch.batchNo, participants: rows.length, date: fmtDateShort(new Date()) });
  return rows.length;
}
