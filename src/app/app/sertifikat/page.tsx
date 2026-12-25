import { and, count, desc, eq, ilike, or } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Filters, PageHead, PAGE_SIZE, Pager, Panel, Select, Table } from "@/components/ui";
import { certificates } from "@/db/schema";
import { asActor, requirePerm } from "@/lib/auth";
import { fmtDateShort, label } from "@/lib/labels";

export const metadata: Metadata = { title: "Sertifikat terbit" };
export default async function CertificateList({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const query = await searchParams, page = Math.max(1, Number(query.hal) || 1);
  const actor = await requirePerm("certificates.read");
  const like = query.q ? `%${query.q.replace(/[%_\\]/g, "\\$&")}%` : null;
  const where = and(like ? or(ilike(certificates.certificateNo, like), ilike(certificates.recipientName, like), ilike(certificates.programTitle, like)) : undefined, query.status ? eq(certificates.status, query.status) : undefined);
  const { rows, total } = await asActor(actor, async (db) => ({ rows: await db.select().from(certificates).where(where).orderBy(desc(certificates.issuedAt), desc(certificates.certificateNo)).limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE), total: (await db.select({ n: count() }).from(certificates).where(where))[0]!.n }));
  return (
    <>
      <PageHead title="Sertifikat terbit" intro="Seluruh sertifikat, termasuk data historis yang sudah diimpor."><a className="btn btn-line" href="/api/export/laporan/sertifikat">Unduh Excel</a></PageHead>
      <Panel flush>
        <Filters q={query.q} placeholder="Nomor, nama, atau program"><Select name="status" label="Status" value={query.status} blank="Semua" options={["active", "expired", "suspended", "revoked", "superseded"].map((v) => [v, label(v)])} /></Filters>
        <Table rows={rows} empty="Belum ada sertifikat yang cocok." columns={[{ head: "Nomor", cell: (r) => <Link className="font-semibold text-royal hover:underline" href={`/app/sertifikat/${r.id}`}>{r.certificateNo}</Link> }, { head: "Nama", cell: (r) => r.recipientName }, { head: "Program", cell: (r) => r.programTitle }, { head: "Terbit", cell: (r) => fmtDateShort(r.issuedAt) }, { head: "Berlaku sampai", cell: (r) => (r.validUntil ? fmtDateShort(r.validUntil) : "Tanpa batas") }, { head: "Status", cell: (r) => <Badge value={r.status} /> }]} />
        <Pager page={page} total={total} params={query} path="/app/sertifikat" />
      </Panel>
    </>
  );
}
