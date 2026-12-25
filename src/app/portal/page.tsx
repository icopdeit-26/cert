import { and, desc, eq, gt, gte, inArray, isNull, lt, sql } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { Badge, PageHead, Panel, Table } from "@/components/ui";
import { certificates, enrollments, examinationAttempts, examinations, learningHistories, trainingBatches, trainingEvaluations, trainingPrograms, trainingSessions } from "@/db/schema";
import { asActor, requireActor } from "@/lib/auth";
import { addDays, fmtDate, fmtDateTime, fmtNumber, today } from "@/lib/labels";

export const metadata: Metadata = { title: "Beranda" };
export default async function PortalHome() {
  const actor = await requireActor("participant"), now = new Date();
  const d = await asActor(actor, async (db) => ({
    sessions: await db.select({ id: trainingSessions.id, topic: trainingSessions.topic, at: trainingSessions.startsAt, enrollment: enrollments.id, title: sql<string>`coalesce(${trainingBatches.title}, ${trainingPrograms.title})` }).from(trainingSessions).innerJoin(trainingBatches, eq(trainingBatches.id, trainingSessions.batchId)).innerJoin(trainingPrograms, eq(trainingPrograms.id, trainingBatches.programId)).innerJoin(enrollments, and(eq(enrollments.batchId, trainingBatches.id), eq(enrollments.status, "confirmed"))).where(and(isNull(trainingSessions.deletedAt), gt(trainingSessions.endsAt, now))).orderBy(trainingSessions.startsAt).limit(6),
    exams: await db.select({ id: examinations.id, title: examinations.title, closes: examinations.closesAt, enrollment: enrollments.id }).from(examinations).innerJoin(enrollments, and(eq(enrollments.batchId, examinations.batchId), eq(enrollments.status, "confirmed"))).where(and(lt(examinations.opensAt, now), gt(examinations.closesAt, now), sql`(select count(*) from ${examinationAttempts} where ${examinationAttempts.examinationId} = ${examinations.id} and ${examinationAttempts.status} <> 'in_progress') < ${examinations.maxAttempts}`)),
    evals: await db.select({ id: enrollments.id, title: sql<string>`coalesce(${trainingBatches.title}, ${trainingPrograms.title})` }).from(enrollments).innerJoin(trainingBatches, eq(trainingBatches.id, enrollments.batchId)).innerJoin(trainingPrograms, eq(trainingPrograms.id, trainingBatches.programId)).leftJoin(trainingEvaluations, eq(trainingEvaluations.enrollmentId, enrollments.id)).where(and(inArray(enrollments.status, ["confirmed", "completed"]), sql`${trainingBatches.endsOn} <= ${today()}`, gte(trainingBatches.endsOn, addDays(today(), -60)), isNull(trainingEvaluations.id))),
    certs: await db.select().from(certificates).orderBy(desc(certificates.issuedAt)).limit(5),
    hours: (await db.select({ n: sql<number>`coalesce(sum(${learningHistories.hours}), 0)::float` }).from(learningHistories))[0]!.n,
  }));
  const todo = [...d.exams.map((x) => ({ key: x.id, text: `Kerjakan ${x.title} sebelum ${fmtDateTime(x.closes)}`, href: `/portal/pelatihan/${x.enrollment}#ujian` })), ...d.evals.map((x) => ({ key: x.id, text: `Isi evaluasi ${x.title}`, href: `/portal/pelatihan/${x.id}#evaluasi` })), ...d.certs.filter((c) => c.status === "active" && c.validUntil && c.validUntil <= addDays(today(), 90)).map((c) => ({ key: c.id, text: `Perpanjang ${c.certificateNo} sebelum ${fmtDate(c.validUntil)}`, href: "/portal/sertifikat" }))];
  return (
    <>
      <PageHead title={`Halo, ${actor.name.split(" ")[0]}`} intro={`Total jam belajar Anda ${fmtNumber(d.hours, 1)} jam.`}><Link className="btn btn-primary" href="/portal/pelatihan">Cari pelatihan</Link></PageHead>
      {todo.length > 0 && <ul className="mb-8 divide-y divide-line border-y border-line">{todo.map((t) => <li key={t.key}><Link href={t.href} className="group flex min-h-13 items-center justify-between gap-4 py-3 font-medium"><span className="group-hover:underline">{t.text}</span><span aria-hidden className="text-royal">→</span></Link></li>)}</ul>}
      <Panel title="Jadwal berikutnya" flush><Table rows={d.sessions} empty="Belum ada sesi mendatang." columns={[{ head: "Waktu", cell: (r) => fmtDateTime(r.at) }, { head: "Pelatihan", cell: (r) => <Link className="font-semibold text-royal hover:underline" href={`/portal/pelatihan/${r.enrollment}`}>{r.title}</Link> }, { head: "Topik", cell: (r) => r.topic }]} /></Panel>
      <Panel title="Sertifikat terbaru" flush><Table rows={d.certs} empty="Sertifikat Anda akan muncul di sini setelah terbit." columns={[{ head: "Program", cell: (r) => <Link className="font-semibold text-royal hover:underline" href="/portal/sertifikat">{r.programTitle}</Link> }, { head: "Nomor", cell: (r) => r.certificateNo }, { head: "Terbit", cell: (r) => fmtDate(r.issuedAt) }, { head: "Status", cell: (r) => <Badge value={r.status} /> }]} /></Panel>
    </>
  );
}
