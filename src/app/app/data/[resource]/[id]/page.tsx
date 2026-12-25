import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmAction } from "@/components/forms";
import { Cell } from "@/components/record-cell";
import { RecordForm } from "@/components/record-form";
import { Facts, PageHead, Panel, Table } from "@/components/ui";
import { asActor, can, requirePerm } from "@/lib/auth";
import { getRecord, listRecords, refLabels, refOptions, visibleFields } from "@/lib/records";
import { optionLabel, RESOURCES } from "@/lib/resources";
import { archive, save } from "../../actions";

export const metadata: Metadata = { title: "Rincian data" };
export default async function RecordPage({ params }: { params: Promise<{ resource: string; id: string }> }) {
  const { resource, id } = await params;
  const def = RESOURCES[resource];
  if (!def) notFound();
  const actor = await requirePerm(def.read);
  const fields = visibleFields(def, actor), editable = can(actor, def.write);
  const data = await asActor(actor, async (db) => {
    const record = await getRecord(db, actor, resource, id);
    if (!record) return null;
    const options: Record<string, [string, string][]> = {};
    if (editable) for (const f of fields) if (f.type === "ref") options[f.name] = await refOptions(db, f.ref!);
    const children = [];
    for (const c of def.children ?? []) {
      const child = RESOURCES[c.resource]!;
      if (!can(actor, child.read)) continue;
      const { rows, total } = await listRecords(db, actor, c.resource, { where: { [c.field]: id }, size: 100 });
      const cols = child.fields.filter((f) => f.list && f.name !== c.field);
      children.push({ ...c, child, rows, total, cols, refs: await refLabels(db, child, rows, cols) });
    }
    return { record, options, children, refs: await refLabels(db, def, [record], fields) };
  });
  if (!data) notFound();
  const { record } = data;
  const lf = def.fields.find((f) => f.name === def.labelField);
  const raw = record[def.labelField];
  const title = lf && raw ? (lf.type === "select" ? optionLabel(lf, String(raw)) : String(raw).slice(0, 110)) : def.title;
  return (
    <>
      <PageHead title={title} back={{ href: `/app/data/${resource}`, label: def.title }}>
        {resource === "materials" && record.fileId ? <a className="btn btn-line" href={`/api/files/${String(record.fileId)}`}>Unduh berkas</a> : null}
        {editable && !def.noArchive && <ConfirmAction action={archive.bind(null, resource)} fields={{ id }} trigger="Arsipkan" className="btn btn-bad" title={`Arsipkan ${def.one} ini?`} text="Data tidak lagi muncul di daftar dan pilihan. Riwayat yang sudah memakainya tetap tersimpan." confirm="Arsipkan" />}
      </PageHead>
      <Panel>{editable ? <RecordForm key={String(record.version)} fields={fields} options={data.options} record={record} action={save.bind(null, resource, id, null)} submit="Simpan perubahan" /> : <Facts items={fields.map((f) => [f.label, <Cell key={f.name} field={f} value={record[f.name]} refs={data.refs} />])} />}</Panel>
      {data.children.map((c) => (
        <Panel key={c.resource} title={c.child.title} flush action={can(actor, c.child.write) ? <Link className="btn btn-line btn-sm" href={`/app/data/${c.resource}/baru?${c.field}=${id}&kembali=/app/data/${resource}/${id}`}>Tambah {c.child.one}</Link> : undefined}>
          <Table rows={c.rows} empty={`Belum ada ${c.child.one}.`} columns={c.cols.map((f, i) => ({ head: f.label, num: ["number", "money"].includes(f.type), cell: (r: (typeof c.rows)[number]) => (i === 0 ? <Link className="font-semibold text-royal hover:underline" href={`/app/data/${c.resource}/${r.id}`}><Cell field={f} value={r[f.name]} refs={c.refs} /></Link> : <Cell field={f} value={r[f.name]} refs={c.refs} />) }))} />
        </Panel>
      ))}
    </>
  );
}
