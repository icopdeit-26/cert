import "server-only";
import { and, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import { asSystem, type Db } from "@/db/client";
import {
  assessors, certificateDocuments, certificateEvents, certificateRenewals, certificateRevocations, certificates, certificateTemplates, certificateTemplateVersions, certificationApplications, certificationApprovals,
  certificationSchemes, competencies, competencyAssessments, cpdRecords, eligibilityRules, enrollments, files, learningHistories, participants, programCompetencies, trainingBatches, trainingEvaluations, trainingPrograms,
  type EligibilityCheck,
} from "@/db/schema";
import { audit, SYSTEM } from "./audit";
import type { Actor } from "./auth";
import { renderCertificate } from "./certificate-pdf";
import { randomToken, sha256 } from "./crypto";
import { env } from "./env";
import { UserError } from "./errors";
import { addMonths, fmtDate, today } from "./labels";
import { queueEmail } from "./notify";
import { nextCertificateNumber } from "./numbering";
import { RULE_LABELS } from "./resources";
import { getSetting } from "./settings";
import { attendanceRates, finalScores } from "./training";

type Who = Pick<Actor, "userId" | "name">;
type Scheme = typeof certificationSchemes.$inferSelect;

/** Kewenangan dan template diperiksa saat pengajuan, lalu diperiksa lagi tepat sebelum terbit. */
export async function schemeProblems(db: Db, scheme: Scheme | undefined): Promise<EligibilityCheck[]> {
  if (!scheme || scheme.deletedAt || scheme.status !== "active") return [{ rule: "scheme", label: "Skema sertifikat aktif", passed: false, detail: "Program belum memiliki skema sertifikat yang aktif." }];
  const external = scheme.issuingAuthority === "partner" || scheme.certificateType === "competency";
  const expired = scheme.authorityValidUntil !== null && scheme.authorityValidUntil < today();
  const out: EligibilityCheck[] = [{ rule: "authority", label: "Kewenangan penerbitan sah", passed: !external || (Boolean(scheme.authorityReference) && !expired), detail: !external ? "Diterbitkan atas nama RTI Institute" : expired ? `Kewenangan berakhir ${fmtDate(scheme.authorityValidUntil)}` : (scheme.authorityReference ?? "Dasar kewenangan belum diisi") }];
  const version = await activeTemplate(db, scheme);
  out.push({ rule: "template", label: "Template sertifikat terbit", passed: Boolean(version), detail: version ? `${version.name} versi ${version.versionNo}` : "Skema belum memakai template yang sudah diterbitkan." });
  return out;
}
async function activeTemplate(db: Db, scheme: Scheme) {
  if (!scheme.templateId) return null;
  const [row] = await db.select({ id: certificateTemplateVersions.id, versionNo: certificateTemplateVersions.versionNo, design: certificateTemplateVersions.design, code: certificateTemplates.code, name: certificateTemplates.name })
    .from(certificateTemplates).innerJoin(certificateTemplateVersions, and(eq(certificateTemplateVersions.templateId, certificateTemplates.id), eq(certificateTemplateVersions.versionNo, certificateTemplates.activeVersion)))
    .where(and(eq(certificateTemplates.id, scheme.templateId), isNull(certificateTemplates.deletedAt)));
  return row ?? null;
}

export type Candidate = { enrollmentId: string; participantId: string; name: string; participantNo: string; status: string; attendance: number; score: number | null; checks: EligibilityCheck[]; eligible: boolean; application: { id: string; status: string; rejectionReason: string | null } | null; certificateId: string | null };
/** Menghitung kelayakan seluruh peserta satu kelas. Hasilnya disimpan sebagai bukti saat pengajuan dibuat. */
export async function evaluateBatch(db: Db, batchId: string): Promise<{ candidates: Candidate[]; scheme: Scheme | null }> {
  const [row] = await db.select({ batch: trainingBatches, program: trainingPrograms, scheme: certificationSchemes }).from(trainingBatches).innerJoin(trainingPrograms, eq(trainingPrograms.id, trainingBatches.programId)).leftJoin(certificationSchemes, eq(certificationSchemes.id, trainingPrograms.schemeId)).where(eq(trainingBatches.id, batchId));
  if (!row) throw new UserError("Kelas tidak ditemukan.");
  const { batch, program, scheme } = row;
  const base = await schemeProblems(db, scheme ?? undefined);
  base.unshift({ rule: "closed", label: "Kelas sudah ditutup", passed: batch.status === "closed", detail: batch.status === "closed" ? `Ditutup ${fmtDate(batch.closedAt)}` : "Tutup kelas setelah kehadiran divalidasi." });
  const rules = scheme ? await db.select().from(eligibilityRules).where(and(eq(eligibilityRules.schemeId, scheme.id), isNull(eligibilityRules.deletedAt))) : [];
  const people = await db.select({ e: enrollments, p: participants }).from(enrollments).innerJoin(participants, eq(participants.id, enrollments.participantId)).where(and(eq(enrollments.batchId, batchId), inArray(enrollments.status, ["confirmed", "completed"]))).orderBy(participants.fullName);
  const ids = people.map((x) => x.e.id);
  if (!ids.length) return { candidates: [], scheme };
  const rates = await attendanceRates(db, batchId), scores = await finalScores(db, batchId);
  const decisions = new Map((await db.select().from(competencyAssessments).where(inArray(competencyAssessments.enrollmentId, ids))).map((d) => [d.enrollmentId, d]));
  const evaluated = new Set((await db.select({ id: trainingEvaluations.enrollmentId }).from(trainingEvaluations).where(inArray(trainingEvaluations.enrollmentId, ids))).map((x) => x.id));
  const [prereq] = program.prerequisiteProgramId ? await db.select().from(trainingPrograms).where(eq(trainingPrograms.id, program.prerequisiteProgramId)) : [];
  const passedBefore = new Set(prereq ? (await db.select({ id: enrollments.participantId }).from(learningHistories).innerJoin(enrollments, eq(enrollments.id, learningHistories.enrollmentId)).innerJoin(trainingBatches, eq(trainingBatches.id, enrollments.batchId))
    .where(and(eq(trainingBatches.programId, prereq.id), eq(learningHistories.outcome, "completed"), inArray(enrollments.participantId, people.map((x) => x.p.id))))).map((x) => x.id) : []);
  const [assessor] = batch.assessorId ? await db.select().from(assessors).where(eq(assessors.id, batch.assessorId)) : [];
  const apps = new Map((await db.select().from(certificationApplications).where(and(inArray(certificationApplications.enrollmentId, ids), eq(certificationApplications.kind, "initial")))).map((a) => [a.enrollmentId!, a]));
  const issued = new Map((await db.select({ id: certificates.id, a: certificates.applicationId }).from(certificates).where(inArray(certificates.enrollmentId, ids))).map((c) => [c.a!, c.id]));

  const candidates = people.map(({ e, p }): Candidate => {
    const attendance = rates.get(e.id) ?? 0, score = scores.get(e.id) ?? null;
    const checks = [...base, { rule: "enrollment", label: "Pendaftaran selesai", passed: e.status === "completed", detail: e.status === "completed" ? "Peserta menyelesaikan kelas" : "Kelas belum ditutup" }];
    for (const r of rules) {
      const label = RULE_LABELS[r.ruleType] ?? r.ruleType, min = r.threshold ?? 0;
      const add = (passed: boolean, detail: string) => checks.push({ rule: r.ruleType, label: r.threshold !== null ? `${label} ${min}${r.ruleType === "min_attendance" ? "%" : ""}` : label, passed, detail });
      if (r.ruleType === "min_attendance") add(attendance >= min, `${attendance}%`);
      else if (r.ruleType === "min_score") add(score !== null && score >= min, score === null ? "Belum ada nilai" : String(score));
      else if (r.ruleType === "competent") {
        const d = decisions.get(e.id), licensed = Boolean(assessor && assessor.status === "active" && (!assessor.licenseValidUntil || assessor.licenseValidUntil >= batch.endsOn));
        add(d?.decision === "competent" && d.appealStatus !== "under_review" && licensed, !d ? "Belum diputuskan asesor" : !licensed ? "Lisensi asesor tidak berlaku pada tanggal asesmen" : d.decision === "competent" ? "Kompeten" : "Belum kompeten");
      } else if (r.ruleType === "evaluation") add(evaluated.has(e.id), evaluated.has(e.id) ? "Sudah diisi" : "Belum diisi peserta");
      else if (r.ruleType === "payment") add(e.paymentStatus === "cleared", e.paymentStatus === "cleared" ? "Lunas atau dijamin" : "Belum diverifikasi keuangan");
      else if (r.ruleType === "prerequisite") add(!prereq || passedBefore.has(p.id), !prereq ? "Program tanpa prasyarat" : passedBefore.has(p.id) ? `Lulus ${prereq.title}` : `Belum menyelesaikan ${prereq.title}`);
      else if (r.ruleType === "profile") add(Boolean(p.phone && p.institution), p.phone && p.institution ? "Lengkap" : "Telepon atau institusi belum diisi");
    }
    const a = apps.get(e.id);
    return { enrollmentId: e.id, participantId: p.id, name: p.fullName, participantNo: p.participantNo, status: e.status, attendance, score, checks, eligible: checks.every((c) => c.passed), application: a ? { id: a.id, status: a.status, rejectionReason: a.rejectionReason } : null, certificateId: a ? (issued.get(a.id) ?? null) : null };
  });
  return { candidates, scheme };
}

export async function submitBatch(db: Db, maker: Who, batchId: string, enrollmentIds: string[]) {
  const { candidates, scheme } = await evaluateBatch(db, batchId);
  const chosen = candidates.filter((c) => enrollmentIds.includes(c.enrollmentId));
  if (!chosen.length || !scheme) throw new UserError("Pilih minimal satu peserta yang memenuhi syarat.");
  const blocked = chosen.find((c) => !c.eligible);
  if (blocked) throw new UserError(`${blocked.name} belum memenuhi syarat: ${blocked.checks.filter((c) => !c.passed).map((c) => c.label).join(", ")}.`);
  let sent = 0;
  for (const c of chosen) {
    if (c.application && c.application.status !== "rejected") continue;
    const fields = { certificateName: c.name, schemeId: scheme.id, eligibility: c.checks, makerId: maker.userId };
    if (c.application) await db.update(certificationApplications).set({ ...fields, status: "pending_check", round: sql`${certificationApplications.round} + 1`, checkerId: null, checkedAt: null, approverId: null, approvedAt: null, rejectionReason: null, submittedAt: new Date(), updatedAt: new Date() }).where(eq(certificationApplications.id, c.application.id));
    else await db.insert(certificationApplications).values({ ...fields, enrollmentId: c.enrollmentId, participantId: c.participantId });
    sent++;
  }
  if (!sent) throw new UserError("Seluruh peserta terpilih sudah diajukan.");
  await audit(db, maker, "certification.submit", "training_batches", batchId, { count: sent });
  return sent;
}

/** Penerbitan ulang dan perpanjangan melewati rantai persetujuan yang sama dengan penerbitan pertama. */
export async function submitFollowUp(db: Db, maker: Who, certificateId: string, kind: "reissue" | "renewal", reason: string) {
  const [row] = await db.select({ c: certificates, p: participants, s: certificationSchemes }).from(certificates).innerJoin(participants, eq(participants.id, certificates.participantId)).leftJoin(certificationSchemes, eq(certificationSchemes.id, certificates.schemeId)).where(eq(certificates.id, certificateId)).for("update", { of: certificates });
  if (!row) throw new UserError("Sertifikat tidak ditemukan.");
  if (!["active", "expired"].includes(row.c.status)) throw new UserError("Hanya sertifikat aktif atau kedaluwarsa yang dapat diperpanjang atau diterbitkan ulang.");
  if (reason.length < 10) throw new UserError("Tulis alasan minimal 10 karakter.");
  if (!row.s) throw new UserError("Sertifikat historis belum dihubungkan dengan skema, jadi belum dapat diperpanjang atau diterbitkan ulang.");
  const checks = await schemeProblems(db, row.s);
  if (kind === "renewal") {
    const since = row.c.issuedAt.toISOString().slice(0, 10);
    const [points] = await db.select({ n: sql<number>`coalesce(sum(${cpdRecords.points}), 0)::int` }).from(cpdRecords).where(and(eq(cpdRecords.participantId, row.p.id), isNull(cpdRecords.deletedAt), sql`${cpdRecords.earnedOn} >= ${since}`));
    checks.push({ rule: "validity", label: "Skema memiliki masa berlaku", passed: row.s.validityMonths !== null, detail: row.s.validityMonths ? `${row.s.validityMonths} bulan` : "Berlaku tanpa batas waktu" });
    checks.push({ rule: "cpd", label: `Poin CPD minimal ${row.s.renewalCpdPoints}`, passed: points!.n >= row.s.renewalCpdPoints, detail: `${points!.n} poin sejak ${fmtDate(since)}` });
  } else checks.push({ rule: "correction", label: "Data peserta terkini", passed: true, detail: `Nama yang akan dicetak: ${row.p.fullName}` });
  const failed = checks.filter((c) => !c.passed);
  if (failed.length) throw new UserError(`Belum memenuhi syarat: ${failed.map((c) => `${c.label} (${c.detail})`).join(", ")}.`);
  const [prior] = await db.select().from(certificationApplications).where(and(eq(certificationApplications.sourceCertificateId, certificateId), eq(certificationApplications.status, "rejected")));
  if (prior && prior.kind !== kind) await db.update(certificationApplications).set({ status: "cancelled", updatedAt: new Date() }).where(eq(certificationApplications.id, prior.id));
  let id: string;
  if (prior && prior.kind === kind) {
    await db.update(certificationApplications).set({ certificateName: row.p.fullName, eligibility: checks, reason, makerId: maker.userId, status: "pending_check", round: prior.round + 1, checkerId: null, checkedAt: null, approverId: null, approvedAt: null, rejectionReason: null, submittedAt: new Date(), updatedAt: new Date() }).where(eq(certificationApplications.id, prior.id));
    id = prior.id;
  } else {
    const [a] = await db.insert(certificationApplications).values({ kind, enrollmentId: row.c.enrollmentId, participantId: row.p.id, schemeId: row.s.id, sourceCertificateId: certificateId, certificateName: row.p.fullName, eligibility: checks, reason, makerId: maker.userId }).returning({ id: certificationApplications.id });
    id = a!.id;
  }
  if (kind === "renewal") await db.update(certificateRenewals).set({ status: "submitted", applicationId: id, updatedAt: new Date() }).where(and(eq(certificateRenewals.certificateId, certificateId), eq(certificateRenewals.status, "requested")));
  await audit(db, maker, `certification.${kind}`, "certificates", certificateId, { application: id, reason });
  return id;
}

export async function decide(db: Db, actor: Who, ids: string[], stage: "check" | "approve", accept: boolean, reason: string | null) {
  if (!ids.length) throw new UserError("Pilih minimal satu pengajuan.");
  if (!accept && (reason ?? "").length < 10) throw new UserError("Tulis alasan penolakan minimal 10 karakter.");
  const expected = stage === "check" ? "pending_check" : "pending_approval";
  const rows = await db.select().from(certificationApplications).where(inArray(certificationApplications.id, ids)).orderBy(certificationApplications.id).for("update");
  for (const a of rows) {
    if (a.status !== expected) throw new UserError(`Pengajuan ${a.certificateName} sudah diproses. Muat ulang halaman.`);
    if (actor.userId === a.makerId || (stage === "approve" && actor.userId === a.checkerId)) throw new UserError(`Anda sudah terlibat pada pengajuan ${a.certificateName}. Pengaju, pemeriksa, dan penyetuju harus orang yang berbeda.`);
    await db.update(certificationApplications).set({
      ...(stage === "check" ? { checkerId: actor.userId, checkedAt: new Date() } : { approverId: actor.userId, approvedAt: new Date() }),
      status: accept ? (stage === "check" ? "pending_approval" : "approved") : "rejected", rejectionReason: accept ? null : reason, updatedAt: new Date(),
    }).where(eq(certificationApplications.id, a.id));
    await db.insert(certificationApprovals).values({ applicationId: a.id, round: a.round, stage, decision: accept ? "accepted" : "rejected", reason, actorId: actor.userId });
    await audit(db, actor, `certification.${stage}.${accept ? "accept" : "reject"}`, "certification_applications", a.id, reason ? { reason } : {});
  }
  return rows.length;
}

/** Menerbitkan satu pengajuan yang sudah disetujui. Pemanggilan berulang mengembalikan sertifikat yang sama. */
export async function issueCertificate(applicationId: string, actor: Who): Promise<{ id: string; certificateNo: string; created: boolean }> {
  return asSystem(async (db) => {
    const [a] = await db.select().from(certificationApplications).where(eq(certificationApplications.id, applicationId)).for("update");
    if (!a) throw new UserError("Pengajuan tidak ditemukan.");
    const [existing] = await db.select().from(certificates).where(eq(certificates.applicationId, applicationId));
    if (existing) return { id: existing.id, certificateNo: existing.certificateNo, created: false };
    if (a.status !== "approved") throw new UserError("Pengajuan belum disetujui pejabat berwenang.");
    const [scheme] = await db.select().from(certificationSchemes).where(eq(certificationSchemes.id, a.schemeId));
    const problem = (await schemeProblems(db, scheme)).find((c) => !c.passed);
    if (problem) throw new UserError(`${problem.label}: ${problem.detail}`);
    const template = (await activeTemplate(db, scheme!))!;
    const [previous] = a.sourceCertificateId ? await db.select().from(certificates).where(eq(certificates.id, a.sourceCertificateId)).for("update") : [];
    const [source] = a.enrollmentId ? await db.select({ e: enrollments, b: trainingBatches, p: trainingPrograms }).from(enrollments).innerJoin(trainingBatches, eq(trainingBatches.id, enrollments.batchId)).innerJoin(trainingPrograms, eq(trainingPrograms.id, trainingBatches.programId)).where(eq(enrollments.id, a.enrollmentId)) : [];
    const [person] = await db.select().from(participants).where(eq(participants.id, a.participantId));
    const issuedAt = new Date(), day = today(), months = scheme!.validityMonths;
    const validUntil = a.kind === "reissue" ? previous!.validUntil : months ? addMonths(a.kind === "renewal" && previous!.validUntil && previous!.validUntil > day ? previous!.validUntil : day, months) : null;
    const title = source ? (template.design.language === "en" && source.p.titleEn ? source.p.titleEn : (source.b.title ?? source.p.title)) : previous!.programTitle;
    const issuer = await getSetting(db, "issuer.name");
    const issuerName = scheme!.issuingAuthority === "partner" ? `${issuer} bersama ${scheme!.partnerName}` : issuer;
    const certificateNo = await nextCertificateNumber(db, scheme!.numberCode, Number(day.slice(0, 4)));
    const token = randomToken(32);
    const [c] = await db.insert(certificates).values({
      certificateNo, verificationToken: token, applicationId, participantId: a.participantId, enrollmentId: a.enrollmentId, clientId: source?.e.clientId ?? previous?.clientId ?? person!.clientId, schemeId: scheme!.id, certificateType: scheme!.certificateType,
      recipientName: a.certificateName, programTitle: title, heldFrom: source?.b.startsOn ?? previous?.heldFrom, heldUntil: source?.b.endsOn ?? previous?.heldUntil, hours: source?.p.durationHours ?? previous?.hours, issuerName, issuedAt, validUntil,
      status: validUntil && validUntil < day ? "expired" : "active", replacesId: previous?.id, templateVersionId: template.id,
    }).returning();
    const mapped = source ? await db.select({ name: competencies.name }).from(programCompetencies).innerJoin(competencies, eq(competencies.id, programCompetencies.competencyId)).where(and(eq(programCompetencies.programId, source.p.id), isNull(programCompetencies.deletedAt))) : [];
    const [logo] = template.design.partnerLogoFileId && scheme!.issuingAuthority === "partner" ? await db.select().from(files).where(eq(files.id, template.design.partnerLogoFileId)) : [];
    const pdf = await renderCertificate({ certificateNo, recipientName: a.certificateName, programTitle: title, heldFrom: c!.heldFrom, heldUntil: c!.heldUntil, hours: c!.hours, issuedAt, validUntil, issuerName, verifyUrl: `${env.appUrl()}/verify/${token}`, certificateId: c!.id, templateLabel: `${template.code} v${template.versionNo}`, competencies: mapped.map((m) => m.name), partnerLogo: logo?.content }, template.design);
    const hash = sha256(pdf);
    await db.insert(certificateDocuments).values({ certificateId: c!.id, content: pdf, sha256: hash, size: pdf.length });
    await db.update(certificates).set({ documentSha256: hash }).where(eq(certificates.id, c!.id));
    await db.insert(certificateEvents).values({ certificateId: c!.id, event: a.kind === "initial" ? "issued" : a.kind === "reissue" ? "reissued" : "renewed", toStatus: c!.status, reason: a.reason, actorId: actor.userId });
    if (previous) {
      await db.update(certificates).set({ status: "superseded", updatedAt: issuedAt }).where(eq(certificates.id, previous.id));
      await db.insert(certificateEvents).values({ certificateId: previous.id, event: "superseded", fromStatus: previous.status, toStatus: "superseded", reason: `Digantikan ${certificateNo}`, actorId: actor.userId });
      await db.update(certificateRenewals).set({ status: "completed", updatedAt: issuedAt }).where(and(eq(certificateRenewals.certificateId, previous.id), inArray(certificateRenewals.status, ["requested", "submitted"])));
    }
    await db.update(certificationApplications).set({ status: "issued", updatedAt: issuedAt }).where(eq(certificationApplications.id, applicationId));
    await queueEmail(db, { template: "certificate.issued", to: person!.email, participantId: person!.id, certificateId: c!.id, key: `certificate:${c!.id}`, vars: { nama: a.certificateName, program: title, nomor: certificateNo, tautan: `${env.appUrl()}/verify/${token}` } });
    await audit(db, actor, "certificate.issue", "certificates", c!.id, { certificateNo, sha256: hash, kind: a.kind });
    return { id: c!.id, certificateNo, created: true };
  }, actor.userId);
}

const CONTROL = { suspend: ["active", "suspended"], restore: ["suspended", "active"], revoke: ["*", "revoked"] } as const;
export async function controlCertificate(db: Db, actor: Who, id: string, act: keyof typeof CONTROL, reason: string) {
  if (reason.length < 10) throw new UserError("Tulis alasan minimal 10 karakter.");
  const [c] = await db.select().from(certificates).where(eq(certificates.id, id)).for("update");
  if (!c) throw new UserError("Sertifikat tidak ditemukan.");
  const [from, target] = CONTROL[act];
  if ((from !== "*" && c.status !== from) || ["revoked", "superseded"].includes(c.status)) throw new UserError("Tindakan ini tidak berlaku untuk status sertifikat saat ini.");
  const to = act === "restore" && c.validUntil && c.validUntil < today() ? "expired" : target;
  await db.update(certificates).set({ status: to, updatedAt: new Date() }).where(eq(certificates.id, id));
  if (act === "revoke") await db.insert(certificateRevocations).values({ certificateId: id, reason, revokedBy: actor.userId });
  await db.insert(certificateEvents).values({ certificateId: id, event: act === "suspend" ? "suspended" : act === "restore" ? "restored" : "revoked", fromStatus: c.status, toStatus: to, reason, actorId: actor.userId });
  await audit(db, actor, `certificate.${act}`, "certificates", id, { certificateNo: c.certificateNo, reason });
  const [p] = await db.select().from(participants).where(eq(participants.id, c.participantId));
  await queueEmail(db, { template: "certificate.status", to: p!.email, participantId: p!.id, key: `certificate-status:${id}:${Date.now()}`, vars: { nama: p!.fullName, nomor: c.certificateNo, program: c.programTitle, status: act === "suspend" ? "ditangguhkan" : act === "restore" ? "dipulihkan" : "dicabut", alasan: reason } });
}
export async function expireCertificates(db: Db) {
  const due = await db.select().from(certificates).where(and(eq(certificates.status, "active"), lt(certificates.validUntil, today()))).limit(500).for("update", { skipLocked: true });
  for (const c of due) {
    await db.update(certificates).set({ status: "expired", updatedAt: new Date() }).where(eq(certificates.id, c.id));
    await db.insert(certificateEvents).values({ certificateId: c.id, event: "expired", fromStatus: "active", toStatus: "expired" });
  }
  if (due.length) await audit(db, SYSTEM, "certificate.expire", "certificates", null, { count: due.length });
  return due.length;
}
