import { and, desc, eq, gte, isNull, notInArray, sql } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { ConfirmAction } from "@/components/forms";
import { Badge, PageHead, Panel, Table } from "@/components/ui";
import { enrollments, trainingBatches, trainingPrograms } from "@/db/schema";
import { asActor, requireActor } from "@/lib/auth";
import { fmtNumber, fmtRange, label, today } from "@/lib/labels";
import { register } from "../actions";

export const metadata: Metadata = { title: "Pelatihan" };
export default async function TrainingPage() {
  const actor = await requireActor("participant");
  const d = await asActor(actor, async (db) => {
    const mine = await db.select({ id: enrollments.id, batchId: enrollments.batchId, status: enrollments.status, no: enrollments.registrationNo, title: sql<string>`coalesce(${trainingBatches.title}, ${trainingPrograms.title})`, a: trainingBatches.startsOn, b: trainingBatches.endsOn }).from(enrollments).innerJoin(trainingBatches, eq(trainingBatches.id, enrollments.batchId)).innerJoin(trainingPrograms, eq(trainingPrograms.id, trainingBatches.programId)).orderBy(desc(trainingBatches.startsOn));
    const joined = mine.filter((m) => !["cancelled", "rejected", "replaced"].includes(m.status)).map((m) => m.batchId);
    return { mine, open: await db.select({ id: trainingBatches.id, title: sql<string>`coalesce(${trainingBatches.title}, ${trainingPrograms.title})`, a: trainingBatches.startsOn, b: trainingBatches.endsOn, method: trainingBatches.method, hours: trainingPrograms.durationHours, about: trainingPrograms.description }).from(trainingBatches).innerJoin(trainingPrograms, eq(trainingPrograms.id, trainingBatches.programId)).where(and(eq(trainingBatches.registrationOpen, true), eq(trainingBatches.trainingType, "public"), isNull(trainingBatches.deletedAt), gte(trainingBatches.startsOn, today()), joined.length ? notInArray(trainingBatches.id, joined) : undefined)).orderBy(trainingBatches.startsOn) };
  });
  return (
    <>
      <PageHead title="Pelatihan" />
      <Panel title="Pelatihan saya" flush><Table rows={d.mine} empty="Anda belum mendaftar pelatihan." columns={[{ head: "Pelatihan", cell: (r) => <><Link className="font-semibold text-royal hover:underline" href={`/portal/pelatihan/${r.id}`}>{r.title}</Link><span className="block text-sm text-muted">{r.no}</span></> }, { head: "Jadwal", cell: (r) => fmtRange(r.a, r.b) }, { head: "Status", cell: (r) => <Badge value={r.status} /> }]} /></Panel>
      <Panel title="Kelas yang membuka pendaftaran" flush><Table rows={d.open} empty="Belum ada kelas publik yang membuka pendaftaran." columns={[{ head: "Pelatihan", cell: (r) => <><span className="font-semibold">{r.title}</span><span className="mt-0.5 block max-w-xl text-sm text-muted">{r.about?.slice(0, 180)}</span></> }, { head: "Jadwal", cell: (r) => fmtRange(r.a, r.b) }, { head: "Metode", cell: (r) => `${label(r.method)}, ${fmtNumber(r.hours, 1)} jam` }, { head: "", cell: (r) => <ConfirmAction action={register.bind(null, r.id) as never} fields={{}} trigger="Daftar" className="btn btn-accent btn-sm" title="Daftar kelas ini?" text={`${r.title}, ${fmtRange(r.a, r.b)}. Pendaftaran dikonfirmasi petugas lewat email.`} confirm="Daftar" /> }]} /></Panel>
    </>
  );
}
