import { desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmAction } from "@/components/forms";
import { Badge, Facts, PageHead, Panel, Table } from "@/components/ui";
import { certificates, corporateClients, cpdRecords, enrollments, learningHistories, participantConsents, participants, trainingBatches, trainingPrograms, users } from "@/db/schema";
import { asActor, can, requirePerm } from "@/lib/auth";
import { fmtDateShort, fmtDateTime, fmtNumber, label } from "@/lib/labels";
import { invite } from "../actions";

export const metadata: Metadata = { title: "Peserta" };
export default async function ParticipantPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const actor = await requirePerm("participants.read");
  const d = await asActor(actor, async (db) => {
    const [row] = await db.select({ p: participants, client: corporateClients.name, account: users.status }).from(participants).leftJoin(corporateClients, eq(corporateClients.id, participants.clientId)).leftJoin(users, eq(users.participantId, participants.id)).where(eq(participants.id, id));
    if (!row || row.p.deletedAt) return null;
    return { ...row, enrolls: await db.select({ id: enrollments.id, status: enrollments.status, no: enrollments.registrationNo, batchId: trainingBatches.id, batch: trainingBatches.batchNo, title: trainingPrograms.title, start: trainingBatches.startsOn }).from(enrollments).innerJoin(trainingBatches, eq(trainingBatches.id, enrollments.batchId)).innerJoin(trainingPrograms, eq(trainingPrograms.id, trainingBatches.programId)).where(eq(enrollments.participantId, id)).orderBy(desc(trainingBatches.startsOn)),
      history: await db.select().from(learningHistories).where(eq(learningHistories.participantId, id)).orderBy(desc(learningHistories.completedOn)), certs: can(actor, "certificates.read") ? await db.select().from(certificates).where(eq(certificates.participantId, id)).orderBy(desc(certificates.issuedAt)) : [], cpd: await db.select().from(cpdRecords).where(eq(cpdRecords.participantId, id)), consents: await db.select().from(participantConsents).where(eq(participantConsents.participantId, id)).orderBy(desc(participantConsents.recordedAt)) };
  });
  if (!d) notFound();
  return (
    <>
      <PageHead title={d.p.fullName} back={{ href: "/app/data/participants", label: "Peserta" }} intro={<span className="flex flex-wrap gap-4"><span>{d.p.participantNo}</span><Badge value={d.p.status} /></span>}>
        {can(actor, "participants.write") && <>{d.account !== "active" && <ConfirmAction action={invite.bind(null, id) as never} fields={{}} trigger={d.account ? "Kirim ulang undangan" : "Undang ke portal"} className="btn btn-line" title="Kirim undangan akun?" text={`Tautan untuk membuat kata sandi dikirim ke ${d.p.email} dan berlaku 72 jam.`} confirm="Kirim" />}<Link className="btn btn-primary" href={`/app/data/participants/${id}`}>Ubah data</Link></>}
      </PageHead>
      <Panel title="Profil"><Facts items={[["Email", d.p.email], ["Telepon", d.p.phone], ["Institusi", d.p.institution], ["Jabatan", d.p.position], ["Perusahaan pelanggan", d.client], ["Akun portal", d.account ? label(d.account) : "Belum diundang"], ["Total jam belajar", `${fmtNumber(d.history.reduce((n, h) => n + h.hours, 0), 1)} jam`], ["Poin CPD", fmtNumber(d.cpd.filter((c) => !c.deletedAt).reduce((n, c) => n + c.points, 0))]]} /></Panel>
      <Panel title="Sertifikat" flush><Table rows={d.certs} empty="Belum ada sertifikat." columns={[{ head: "Nomor", cell: (r) => <Link className="font-semibold text-royal hover:underline" href={`/app/sertifikat/${r.id}`}>{r.certificateNo}</Link> }, { head: "Program", cell: (r) => r.programTitle }, { head: "Terbit", cell: (r) => fmtDateShort(r.issuedAt) }, { head: "Status", cell: (r) => <Badge value={r.status} /> }]} /></Panel>
      <Panel title="Pendaftaran" flush><Table rows={d.enrolls} empty="Belum pernah mendaftar." columns={[{ head: "Kelas", cell: (r) => <Link className="font-semibold text-royal hover:underline" href={`/app/kelas/${r.batchId}`}>{r.title}<span className="block text-sm font-normal text-muted">{r.batch}</span></Link> }, { head: "Mulai", cell: (r) => fmtDateShort(r.start) }, { head: "Status", cell: (r) => <Badge value={r.status} /> }]} /></Panel>
      <Panel title="Riwayat belajar" flush><Table rows={d.history} empty="Riwayat dibuat saat kelas ditutup atau melalui impor." columns={[{ head: "Program", cell: (r) => r.programTitle }, { head: "Selesai", cell: (r) => fmtDateShort(r.completedOn) }, { head: "Jam", num: true, cell: (r) => fmtNumber(r.hours, 1) }, { head: "Kehadiran", num: true, cell: (r) => (r.attendanceRate === null ? "–" : `${fmtNumber(r.attendanceRate, 1)}%`) }, { head: "Nilai", num: true, cell: (r) => fmtNumber(r.finalScore, 1) }, { head: "Hasil", cell: (r) => (r.outcome === "completed" ? <Badge value="completed" /> : <span className="badge text-bad">Tidak selesai</span>) }]} /></Panel>
      <Panel title="Persetujuan pemrosesan data" flush><Table rows={d.consents} empty="Belum ada catatan persetujuan dari peserta." columns={[{ head: "Tujuan", cell: (r) => (r.purpose === "training_administration" ? "Administrasi pelatihan dan sertifikasi" : "Informasi program berikutnya") }, { head: "Keputusan", cell: (r) => (r.granted ? "Disetujui" : "Ditarik") }, { head: "Versi", cell: (r) => r.policyVersion }, { head: "Waktu", cell: (r) => fmtDateTime(r.recordedAt) }]} /></Panel>
    </>
  );
}
