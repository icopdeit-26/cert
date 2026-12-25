import { isNull } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { Badge, PageHead, Panel, Table } from "@/components/ui";
import { certificateTemplates } from "@/db/schema";
import { asActor, can, requirePerm } from "@/lib/auth";
import { label } from "@/lib/labels";

export const metadata: Metadata = { title: "Template sertifikat" };
export default async function TemplateList() {
  const actor = await requirePerm("certificates.read");
  const rows = await asActor(actor, (db) => db.select().from(certificateTemplates).where(isNull(certificateTemplates.deletedAt)).orderBy(certificateTemplates.code));
  return (
    <><PageHead title="Template sertifikat" intro="Setiap perubahan menjadi versi baru. Sertifikat lama tetap memakai versi saat diterbitkan.">{can(actor, "templates.write") && <Link className="btn btn-primary" href="/app/template/baru">Buat template</Link>}</PageHead>
      <Panel flush><Table rows={rows} empty="Belum ada template. Buat template, lalu minta pejabat penyetuju menerbitkannya." columns={[{ head: "Kode", cell: (r) => <Link className="font-semibold text-royal hover:underline" href={`/app/template/${r.id}`}>{r.code}</Link> }, { head: "Nama", cell: (r) => r.name }, { head: "Jenis", cell: (r) => label(r.certificateType) }, { head: "Versi aktif", num: true, cell: (r) => r.activeVersion ?? "–" }, { head: "Status", cell: (r) => <Badge value={r.status} /> }]} /></Panel></>
  );
}
