import "server-only";
import { and, eq, inArray, isNull, lte, or, sql } from "drizzle-orm";
import nodemailer from "nodemailer";
import { asSystem } from "@/db/client";
import { certificateDocuments, certificates, enrollments, jobs, notificationDeliveryLogs, notifications, participants, rateLimits, sessions, trainingBatches, trainingPrograms } from "@/db/schema";
import { audit, SYSTEM } from "./audit";
import { expireCertificates, issueCertificate } from "./certification";
import { env } from "./env";
import { UserError } from "./errors";
import { addDays, fmtDate, fmtRange, today } from "./labels";
import { enqueue, queueEmail } from "./notify";

type Job = typeof jobs.$inferSelect;
class Held extends Error {}

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
function html(body: string) {
  const text = escapeHtml(body).replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" style="color:#1b4b8a">${u}</a>`).replace(/\n/g, "<br>");
  return `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#0b1f3a;max-width:560px;margin:auto;padding:24px"><div style="border-left:4px solid #f59a0b;padding-left:12px;font-size:18px;font-weight:bold;margin-bottom:20px">RTI Institute</div>${text}</div>`;
}
async function sendEmail(job: Job) {
  const smtp = env.smtp();
  if (!smtp) throw new Held("SMTP belum diatur.");
  const { n, doc } = await asSystem(async (db) => {
    const [n] = await db.select().from(notifications).where(eq(notifications.id, String(job.payload.notificationId)));
    const [doc] = n?.attachmentCertificateId ? await db.select({ content: certificateDocuments.content, no: certificates.certificateNo }).from(certificateDocuments).innerJoin(certificates, eq(certificates.id, certificateDocuments.certificateId)).where(eq(certificateDocuments.certificateId, n.attachmentCertificateId)) : [];
    return { n, doc };
  });
  if (!n || n.status === "sent") return;
  let error: string | null = null;
  try {
    const transport = nodemailer.createTransport({ host: smtp.host, port: smtp.port, secure: smtp.secure, auth: smtp.auth, requireTLS: !smtp.secure && !["localhost", "127.0.0.1"].includes(smtp.host), connectionTimeout: 10_000, socketTimeout: 20_000 });
    await transport.sendMail({ from: smtp.from, to: n.recipientEmail, subject: n.subject, text: n.body, html: html(n.body), messageId: `<${n.id}@rticert>`, attachments: doc ? [{ filename: `Sertifikat ${doc.no.replace(/[^A-Za-z0-9]+/g, "-")}.pdf`, content: doc.content, contentType: "application/pdf" }] : [] });
  } catch (e) {
    error = (e as Error).message.slice(0, 300);
  }
  await asSystem(async (db) => {
    await db.insert(notificationDeliveryLogs).values({ notificationId: n.id, attempt: job.attempts, outcome: error ? "failed" : "sent", detail: error });
    await db.update(notifications).set(error ? { status: "failed" } : { status: "sent", sentAt: new Date() }).where(eq(notifications.id, n.id));
  });
  if (error) throw new Error(error);
}

/** Pemindaian harian: kunci idempotensi per tanggal membuatnya aman dipanggil berkali-kali. */
export async function dailyScan() {
  return asSystem(async (db) => {
    const day = today();
    const expired = await expireCertificates(db);
    let reminders = 0;
    for (const left of [90, 60, 30, 7]) {
      const rows = await db.select({ c: certificates, p: participants }).from(certificates).innerJoin(participants, eq(participants.id, certificates.participantId)).where(and(eq(certificates.status, "active"), eq(certificates.validUntil, addDays(day, left))));
      for (const { c, p } of rows) if (await queueEmail(db, { template: "certificate.renewal", to: p.email, participantId: p.id, key: `renewal:${c.id}:${c.validUntil}:${left}`, vars: { nama: p.fullName, program: c.programTitle, nomor: c.certificateNo, sisa: String(left), tanggal: fmtDate(c.validUntil), tautan: `${env.appUrl()}/portal/sertifikat` } })) reminders++;
    }
    const upcoming = await db.select({ e: enrollments, p: participants, b: trainingBatches, g: trainingPrograms }).from(enrollments).innerJoin(participants, eq(participants.id, enrollments.participantId)).innerJoin(trainingBatches, eq(trainingBatches.id, enrollments.batchId)).innerJoin(trainingPrograms, eq(trainingPrograms.id, trainingBatches.programId))
      .where(and(eq(enrollments.status, "confirmed"), inArray(trainingBatches.startsOn, [addDays(day, 3), addDays(day, 1)]), inArray(trainingBatches.status, ["planned", "open"]), isNull(trainingBatches.deletedAt)));
    for (const { e, p, b, g } of upcoming) if (await queueEmail(db, { template: "training.reminder", to: p.email, participantId: p.id, key: `reminder:${e.id}:${b.startsOn}:${day}`, vars: { nama: p.fullName, program: b.title ?? g.title, jadwal: fmtRange(b.startsOn, b.endsOn), tautan: `${env.appUrl()}/portal` } })) reminders++;
    await db.delete(rateLimits).where(sql`${rateLimits.windowStart} < now() - interval '2 days'`);
    await db.delete(sessions).where(sql`${sessions.expiresAt} < now() - interval '30 days'`);
    return { expired, reminders };
  });
}
async function run(job: Job) {
  if (job.type === "email.send") return sendEmail(job);
  if (job.type === "certificate.issue") { await issueCertificate(String(job.payload.applicationId), { userId: String(job.payload.actorId), name: String(job.payload.actorName) }); return; }
  if (job.type === "daily.scan") { await dailyScan(); return; }
  throw new Error(`Jenis pekerjaan ${job.type} tidak dikenal.`);
}
/** Dipanggil cron Hostinger. Batas waktu menjaga proses selesai jauh sebelum batas 120 detik server. */
export async function runJobs(budgetMs = 45_000) {
  const stop = Date.now() + budgetMs;
  const tally = { done: 0, failed: 0, dead: 0, held: 0 };
  await asSystem((db) => enqueue(db, "daily.scan", {}, `daily:${today()}`));
  if (env.smtp()) await asSystem(async (db) => {
    await db.update(jobs).set({ status: "queued", runAt: new Date() }).where(eq(jobs.status, "held"));
    await db.update(notifications).set({ status: "queued" }).where(eq(notifications.status, "held"));
  });
  while (Date.now() < stop) {
    // Pekerjaan yang ditinggal proses mati diambil lagi setelah 10 menit.
    const job = await asSystem(async (db) => {
      const [j] = await db.select().from(jobs).where(and(or(eq(jobs.status, "queued"), eq(jobs.status, "running")), lte(jobs.runAt, new Date()))).orderBy(jobs.runAt).limit(1).for("update", { skipLocked: true });
      if (!j) return null;
      const [claimed] = await db.update(jobs).set({ status: "running", attempts: j.attempts + 1, runAt: new Date(Date.now() + 10 * 60_000) }).where(eq(jobs.id, j.id)).returning();
      return claimed!;
    });
    if (!job) break;
    let patch: Partial<Job>;
    try {
      await run(job);
      patch = { status: "done", finishedAt: new Date(), lastError: null };
      tally.done++;
    } catch (e) {
      const message = (e as Error).message.slice(0, 500);
      if (e instanceof Held) { patch = { status: "held", attempts: job.attempts - 1, lastError: message }; tally.held++; }
      else if (job.attempts >= job.maxAttempts || e instanceof UserError) { patch = { status: "dead", finishedAt: new Date(), lastError: message }; tally.dead++; }
      else { patch = { status: "queued", runAt: new Date(Date.now() + 60_000 * 4 ** (job.attempts - 1)), lastError: message }; tally.failed++; }
    }
    await asSystem(async (db) => {
      await db.update(jobs).set(patch).where(eq(jobs.id, job.id));
      if (job.type === "email.send" && (patch.status === "held" || patch.status === "dead")) await db.update(notifications).set({ status: patch.status }).where(eq(notifications.id, String(job.payload.notificationId)));
      if (patch.status === "dead") await audit(db, SYSTEM, "job.dead", "jobs", job.id, { type: job.type, error: patch.lastError });
    });
  }
  return tally;
}
