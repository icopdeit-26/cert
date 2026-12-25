import { and, eq, gte, isNull, lte, sql } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHead, Panel, Table } from "@/components/ui";
import { certificates, corporateClients, enrollments, participants } from "@/db/schema";
import { asActor, requireActor } from "@/lib/auth";
import { addDays, fmtDate, fmtNumber, today } from "@/lib/labels";

export const metadata: Metadata = { title: "Beranda" };
export default async function CorporateHome() {
  const actor = await requireActor("corporate"), n = sql<number>`count(*)::int`;
  const d = await asActor(actor, async (db) => ({ client: (await db.select().from(corporateClients))[0], people: (await db.select({ n }).from(participants).where(isNull(participants.deletedAt)))[0]!.n, running: (await db.select({ n }).from(enrollments).where(eq(enrollments.status, "confirmed")))[0]!.n, done: (await db.select({ n }).from(enrollments).where(eq(enrollments.status, "completed")))[0]!.n, certs: (await db.select({ n }).from(certificates).where(eq(certificates.status, "active")))[0]!.n, due: await db.select().from(certificates).where(and(eq(certificates.status, "active"), gte(certificates.validUntil, today()), lte(certificates.validUntil, addDays(today(), 90)))).orderBy(certificates.validUntil) }));
  return (
    <>
      <PageHead title={d.client?.name ?? "Portal perusahaan"} intro={d.client?.contractEnd ? `Kontrak ${d.client.contractReference ?? ""} berlaku sampai ${fmtDate(d.client.contractEnd)}.` : undefined}><Link className="btn btn-primary" href="/korporat/pelatihan">Daftarkan pegawai</Link></PageHead>
      {!d.client?.dataProcessingBasis && <p className="notice notice-warn mb-6">Nilai dan sertifikat pegawai belum dapat dibuka karena dasar pemrosesan data antara perusahaan Anda dan RTI Institute belum dicatat.</p>}
      <dl className="mb-8 grid grid-cols-2 gap-6 border-y border-line py-5 md:grid-cols-4">{[["Pegawai terdaftar", d.people], ["Sedang mengikuti", d.running], ["Menyelesaikan kelas", d.done], ["Sertifikat aktif", d.certs]].map(([k, v]) => <div key={k}><dt className="text-sm text-muted">{k}</dt><dd className="font-serif text-4xl">{fmtNumber(Number(v))}</dd></div>)}</dl>
      <Panel title="Sertifikat yang perlu diperpanjang" note="Berakhir dalam 90 hari" flush><Table rows={d.due} empty="Tidak ada sertifikat yang segera berakhir." columns={[{ head: "Pegawai", cell: (r) => r.recipientName }, { head: "Program", cell: (r) => r.programTitle }, { head: "Berakhir", cell: (r) => fmtDate(r.validUntil) }]} /></Panel>
    </>
  );
}
