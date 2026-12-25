import { and, desc, eq, isNull, notInArray, sql } from "drizzle-orm";
import type { Metadata } from "next";
import { Badge, PageHead, Panel, Table } from "@/components/ui";
import { certificates, competencies, cpdRecords, enrollments, learningHistories, programCompetencies, trainingBatches, trainingPrograms } from "@/db/schema";
import { asActor, requireActor } from "@/lib/auth";
import { fmtDate, fmtDateShort, fmtNumber, label } from "@/lib/labels";

export const metadata: Metadata = { title: "Learning Passport" };
export default async function Passport() {
  const actor = await requireActor("participant");
  const d = await asActor(actor, async (db) => {
    const history = await db.select().from(learningHistories).orderBy(desc(learningHistories.completedOn));
    const taken = (await db.select({ id: trainingBatches.programId, cat: trainingPrograms.categoryId }).from(enrollments).innerJoin(trainingBatches, eq(trainingBatches.id, enrollments.batchId)).innerJoin(trainingPrograms, eq(trainingPrograms.id, trainingBatches.programId)).innerJoin(learningHistories, and(eq(learningHistories.enrollmentId, enrollments.id), eq(learningHistories.outcome, "completed"))));
    const ids = [...new Set(taken.map((t) => t.id))], cats = [...new Set(taken.map((t) => t.cat).filter((c): c is string => c !== null))];
    return { history, certs: await db.select().from(certificates).orderBy(desc(certificates.issuedAt)), cpd: await db.select().from(cpdRecords).where(isNull(cpdRecords.deletedAt)).orderBy(desc(cpdRecords.earnedOn)),
      skills: ids.length ? await db.selectDistinct({ id: competencies.id, name: competencies.name, level: programCompetencies.level }).from(programCompetencies).innerJoin(competencies, eq(competencies.id, programCompetencies.competencyId)).where(and(isNull(programCompetencies.deletedAt), sql`${programCompetencies.programId} in ${ids}`)) : [],
      next: cats.length ? await db.select({ id: trainingPrograms.id, title: trainingPrograms.title, hours: trainingPrograms.durationHours }).from(trainingPrograms).where(and(eq(trainingPrograms.status, "published"), sql`${trainingPrograms.categoryId} in ${cats}`, notInArray(trainingPrograms.id, ids))).limit(5) : [] };
  });
  const active = d.certs.filter((c) => c.status === "active").length;
  return (
    <>
      <PageHead title="Learning Passport" intro="Ringkasan kompetensi, jam belajar, dan sertifikat Anda di RTI Institute." />
      <dl className="mb-8 grid grid-cols-2 gap-6 border-y border-line py-5 md:grid-cols-4">{[["Jam belajar", fmtNumber(d.history.reduce((n, h) => n + h.hours, 0), 1)], ["Program selesai", fmtNumber(d.history.filter((h) => h.outcome === "completed").length)], ["Sertifikat aktif", fmtNumber(active)], ["Poin CPD", fmtNumber(d.cpd.reduce((n, c) => n + c.points, 0))]].map(([k, v]) => <div key={k}><dt className="text-sm text-muted">{k}</dt><dd className="font-serif text-4xl">{v}</dd></div>)}</dl>
      <Panel title="Kompetensi yang diperoleh" note="Berasal dari pemetaan kompetensi pada program yang Anda selesaikan">{d.skills.length ? <ul className="grid gap-x-8 sm:grid-cols-2">{d.skills.map((s) => <li key={s.id} className="flex justify-between gap-4 border-b border-line py-2.5"><span className="font-medium">{s.name}</span><span className="text-muted">{label(s.level)}</span></li>)}</ul> : <p className="text-muted">Kompetensi tampil setelah Anda menyelesaikan program yang sudah dipetakan.</p>}</Panel>
      <Panel title="Riwayat pelatihan" flush><Table rows={d.history} empty="Belum ada riwayat pelatihan." columns={[{ head: "Program", cell: (r) => <><span className="font-semibold">{r.programTitle}</span><span className="block text-sm text-muted">{r.provider}</span></> }, { head: "Selesai", cell: (r) => fmtDate(r.completedOn) }, { head: "Jam", num: true, cell: (r) => fmtNumber(r.hours, 1) }, { head: "Nilai", num: true, cell: (r) => fmtNumber(r.finalScore, 1) }, { head: "Hasil", cell: (r) => (r.outcome === "completed" ? <Badge value="completed" /> : <span className="badge text-bad">Tidak selesai</span>) }]} /></Panel>
      <Panel title="Poin CPD" flush><Table rows={d.cpd} empty="Belum ada poin CPD." columns={[{ head: "Aktivitas", cell: (r) => r.activity }, { head: "Tanggal", cell: (r) => fmtDateShort(r.earnedOn) }, { head: "Poin", num: true, cell: (r) => r.points }]} /></Panel>
      {d.next.length > 0 && <Panel title="Program lanjutan" note="Program lain pada bidang yang sudah Anda pelajari"><ul className="divide-y divide-line">{d.next.map((p) => <li key={p.id} className="flex justify-between gap-4 py-2.5"><span className="font-medium">{p.title}</span><span className="text-muted">{fmtNumber(p.hours, 1)} jam</span></li>)}</ul></Panel>}
    </>
  );
}
