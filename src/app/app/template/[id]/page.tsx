import { desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmAction } from "@/components/forms";
import { TemplateForm } from "@/components/template-form";
import { Badge, PageHead, Panel, Table } from "@/components/ui";
import { certificateTemplates, certificateTemplateVersions, users } from "@/db/schema";
import { asActor, can, requirePerm } from "@/lib/auth";
import { fmtDateTime } from "@/lib/labels";
import { publish } from "../actions";

export const metadata: Metadata = { title: "Rancang template" };
export default async function TemplatePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ versi?: string }> }) {
  const { id } = await params, { versi } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const actor = await requirePerm("certificates.read");
  const { t, versions } = await asActor(actor, async (db) => ({ t: (await db.select().from(certificateTemplates).where(eq(certificateTemplates.id, id)))[0], versions: await db.select({ id: certificateTemplateVersions.id, v: certificateTemplateVersions, author: users.name }).from(certificateTemplateVersions).leftJoin(users, eq(users.id, certificateTemplateVersions.createdBy)).where(eq(certificateTemplateVersions.templateId, id)).orderBy(desc(certificateTemplateVersions.versionNo)) }));
  if (!t || !versions[0]) notFound();
  const shown = versions.find((x) => String(x.v.versionNo) === versi) ?? versions[0];
  return (
    <>
      <PageHead title={t.name} back={{ href: "/app/template", label: "Template sertifikat" }} intro={<span className="flex items-center gap-4"><span>{t.code}</span><Badge value={t.status} /></span>} />
      <Panel title={`Pratinjau versi ${shown.v.versionNo}`} note="Memakai data contoh dan tanda CONTOH." action={<a className="btn btn-line btn-sm" href={`/api/template/${id}/${shown.v.versionNo}`} target="_blank" rel="noreferrer">Buka PDF</a>}>
        <iframe title={`Pratinjau ${t.name}`} src={`/api/template/${id}/${shown.v.versionNo}#toolbar=0&view=FitH`} className={`w-full rounded-lg border border-line bg-wash ${shown.v.design.orientation === "landscape" ? "aspect-[1.4]" : "aspect-[0.72] max-w-xl"}`} />
      </Panel>
      <Panel title="Versi" flush><Table rows={versions} empty="" columns={[{ head: "Versi", cell: (r) => <Link className="font-semibold text-royal hover:underline" href={`/app/template/${id}?versi=${r.v.versionNo}`}>Versi {r.v.versionNo}</Link> }, { head: "Dirancang", cell: (r) => <>{r.author ?? "–"}<span className="block text-sm text-muted">{fmtDateTime(r.v.createdAt)}</span></> }, { head: "Status", cell: (r) => (t.activeVersion === r.v.versionNo ? <span className="badge text-ok">Dipakai untuk penerbitan</span> : r.v.publishedAt ? "Pernah dipakai" : "Rancangan") }, { head: "", cell: (r) => (can(actor, "templates.publish") && t.activeVersion !== r.v.versionNo ? <ConfirmAction action={publish.bind(null, id, r.v.versionNo) as never} fields={{}} trigger="Terbitkan" title={`Terbitkan versi ${r.v.versionNo}?`} text="Seluruh sertifikat baru dengan template ini akan memakai versi tersebut." confirm="Terbitkan" /> : null) }]} /></Panel>
      {can(actor, "templates.write") && <Panel title="Ubah rancangan"><TemplateForm key={versions[0].v.versionNo} id={id} meta={t} design={shown.v.design} /></Panel>}
    </>
  );
}
