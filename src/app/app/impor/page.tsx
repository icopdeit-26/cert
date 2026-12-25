import { desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, Submit } from "@/components/forms";
import { Badge, PageHead, Panel, Select, Table } from "@/components/ui";
import { importJobs, users } from "@/db/schema";
import { asActor, can, requirePerm } from "@/lib/auth";
import { IMPORTS } from "@/lib/imports";
import { fmtDateTime, fmtNumber } from "@/lib/labels";
import { upload } from "./actions";

export const metadata: Metadata = { title: "Impor data" };
export default async function ImportPage() {
  const actor = await requirePerm("participants.import", "imports.approve");
  const rows = await asActor(actor, (db) => db.select({ id: importJobs.id, kind: importJobs.kind, file: importJobs.fileName, total: importJobs.totalRows, errors: importJobs.errorRows, dup: importJobs.duplicateRows, done: importJobs.importedRows, status: importJobs.status, at: importJobs.createdAt, maker: users.name }).from(importJobs).innerJoin(users, eq(users.id, importJobs.makerId)).orderBy(desc(importJobs.createdAt)).limit(100));
  return (
    <>
      <PageHead title="Impor data" intro="Setiap berkas diperiksa lebih dulu. Data baru tersimpan setelah Anda menyetujui pratinjaunya." />
      {can(actor, "participants.import") && <Panel title="Unggah berkas"><ActionForm action={upload} className="grid gap-5"><div className="grid gap-5 md:grid-cols-2"><Select name="kind" label="Jenis data" options={Object.entries(IMPORTS).map(([k, v]) => [k, v.title])} /><div><label className="label" htmlFor="file">Berkas Excel atau CSV</label><input id="file" name="file" type="file" accept=".xlsx,.csv" required className="input" /><p className="hint">Maksimal 5.000 baris dan 8 MB.</p></div></div><div><Submit>Periksa berkas</Submit></div></ActionForm>
        <p className="mt-5 text-sm text-muted">Unduh contoh: {Object.entries(IMPORTS).map(([k, v], i) => <span key={k}>{i > 0 && ", "}<a className="font-semibold text-royal underline" href={`/api/export/template/${k}`}>{v.title}</a></span>)}</p></Panel>}
      <Panel title="Riwayat impor" flush><Table rows={rows} empty="Belum ada impor." columns={[{ head: "Berkas", cell: (r) => <><Link className="font-semibold text-royal hover:underline" href={`/app/impor/${r.id}`}>{r.file}</Link><span className="block text-sm text-muted">{IMPORTS[r.kind]?.title}</span></> }, { head: "Pengunggah", cell: (r) => <>{r.maker}<span className="block text-sm text-muted">{fmtDateTime(r.at)}</span></> }, { head: "Baris", num: true, cell: (r) => fmtNumber(r.total) }, { head: "Bermasalah", num: true, cell: (r) => fmtNumber(r.errors) }, { head: "Duplikat", num: true, cell: (r) => fmtNumber(r.dup) }, { head: "Tersimpan", num: true, cell: (r) => fmtNumber(r.done) }, { head: "Status", cell: (r) => <Badge value={r.status} /> }]} /></Panel>
    </>
  );
}
