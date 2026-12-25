import { and, desc, eq, gte, inArray, isNull, or, sql } from "drizzle-orm";
import type { Metadata } from "next";
import { ActionForm, SelectAll, Submit } from "@/components/forms";
import { Badge, PageHead, Panel, Select, Table } from "@/components/ui";
import { assessmentResults, attendanceRecords, enrollments, participants, trainingBatches, trainingPrograms, trainingSessions } from "@/db/schema";
import { asActor, requireActor } from "@/lib/auth";
import { fmtNumber, fmtRange, today } from "@/lib/labels";
import { enrollEmployees } from "../actions";

export const metadata: Metadata = { title: "Pelatihan" };
export default async function CorporateTraining() {
  const actor = await requireActor("corporate"), title = sql<string>`coalesce(${trainingBatches.title}, ${trainingPrograms.title})`;
  const d = await asActor(actor, async (db) => ({
    rows: await db.select({ id: enrollments.id, name: participants.fullName, title, a: trainingBatches.startsOn, b: trainingBatches.endsOn, status: enrollments.status,
      present: sql<number>`(select count(*)::int from ${attendanceRecords} r where r.enrollment_id = ${enrollments.id} and r.status in ('present','late'))`, sessions: sql<number>`(select count(*)::int from ${trainingSessions} s where s.batch_id = ${trainingBatches.id} and s.deleted_at is null)`, score: sql<number | null>`(select r.score::float from ${assessmentResults} r where r.enrollment_id = ${enrollments.id} and r.kind = 'final')` }).from(enrollments).innerJoin(participants, eq(participants.id, enrollments.participantId)).innerJoin(trainingBatches, eq(trainingBatches.id, enrollments.batchId)).innerJoin(trainingPrograms, eq(trainingPrograms.id, trainingBatches.programId)).orderBy(desc(trainingBatches.startsOn), participants.fullName).limit(500),
    open: await db.select({ id: trainingBatches.id, title, a: trainingBatches.startsOn, b: trainingBatches.endsOn }).from(trainingBatches).innerJoin(trainingPrograms, eq(trainingPrograms.id, trainingBatches.programId)).where(and(isNull(trainingBatches.deletedAt), eq(trainingBatches.registrationOpen, true), inArray(trainingBatches.status, ["planned", "open"]), gte(trainingBatches.startsOn, today()), or(eq(trainingBatches.clientId, actor.clientId!), eq(trainingBatches.trainingType, "public")))).orderBy(trainingBatches.startsOn),
    people: await db.select({ id: participants.id, name: participants.fullName, position: participants.position }).from(participants).where(and(isNull(participants.deletedAt), eq(participants.status, "active"))).orderBy(participants.fullName).limit(500),
  }));
  return (
    <>
      <PageHead title="Pelatihan"><a className="btn btn-line" href="/api/export/korporat">Unduh laporan</a></PageHead>
      <Panel title="Pelatihan pegawai" flush><Table rows={d.rows} empty="Belum ada pegawai yang terdaftar di pelatihan." columns={[{ head: "Pegawai", cell: (r) => <span className="font-semibold">{r.name}</span> }, { head: "Pelatihan", cell: (r) => <>{r.title}<span className="block text-sm text-muted">{fmtRange(r.a, r.b)}</span></> }, { head: "Kehadiran", num: true, cell: (r) => (r.sessions ? `${r.present} dari ${r.sessions} sesi` : "–") }, { head: "Nilai akhir", num: true, cell: (r) => fmtNumber(r.score, 1) }, { head: "Status", cell: (r) => <Badge value={r.status} /> }]} /></Panel>
      <Panel title="Daftarkan pegawai">{d.open.length === 0 ? <p className="text-muted">Belum ada kelas yang membuka pendaftaran. Ajukan program in-house melalui menu Permintaan.</p> : d.people.length === 0 ? <p className="text-muted">Tambahkan pegawai terlebih dahulu.</p> : <ActionForm action={enrollEmployees} clear className="grid gap-5"><Select name="batchId" label="Kelas" options={d.open.map((o) => [o.id, `${o.title}, ${fmtRange(o.a, o.b)}`])} /><fieldset id="people"><legend className="label">Pegawai</legend><SelectAll form="people" /><div className="grid max-h-96 gap-x-6 overflow-y-auto sm:grid-cols-2">{d.people.map((p) => <label key={p.id} className="flex min-h-11 items-center gap-3 border-b border-line py-1.5"><input type="checkbox" name="ids" value={p.id} /><span>{p.name}{p.position && <span className="block text-sm text-muted">{p.position}</span>}</span></label>)}</div></fieldset><div><Submit>Daftarkan yang dipilih</Submit></div></ActionForm>}</Panel>
    </>
  );
}
