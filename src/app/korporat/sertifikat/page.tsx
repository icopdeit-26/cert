import { desc } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { Badge, PageHead, Panel, Table } from "@/components/ui";
import { certificates } from "@/db/schema";
import { asActor, requireActor } from "@/lib/auth";
import { fmtDateShort } from "@/lib/labels";

export const metadata: Metadata = { title: "Sertifikat" };
export default async function CorporateCertificates() {
  const actor = await requireActor("corporate");
  const rows = await asActor(actor, (db) => db.select().from(certificates).orderBy(desc(certificates.issuedAt)).limit(1000));
  return <><PageHead title="Sertifikat pegawai" intro="Tampil sesuai dasar pemrosesan data yang dicatat dalam kerja sama." /><Panel flush><Table rows={rows} empty="Belum ada sertifikat yang dapat ditampilkan." columns={[{ head: "Pegawai", cell: (r) => <span className="font-semibold">{r.recipientName}</span> }, { head: "Program", cell: (r) => <>{r.programTitle}<span className="block text-sm text-muted">{r.certificateNo}</span></> }, { head: "Terbit", cell: (r) => fmtDateShort(r.issuedAt) }, { head: "Berlaku sampai", cell: (r) => (r.validUntil ? fmtDateShort(r.validUntil) : "Tanpa batas") }, { head: "Status", cell: (r) => <Badge value={r.status} /> }, { head: "", cell: (r) => <span className="flex flex-wrap gap-2">{r.documentSha256 && <a className="btn btn-line btn-sm" href={`/api/sertifikat/${r.id}/pdf`}>PDF</a>}<Link className="btn btn-line btn-sm" href={`/verify/${r.verificationToken}`}>Verifikasi</Link></span> }]} /></Panel></>;
}
