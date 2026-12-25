import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm, ConfirmAction, Submit } from "@/components/forms";
import { Badge, PageHead, Panel, Select, Table } from "@/components/ui";
import { importJobs, users } from "@/db/schema";
import { asActor, can, requirePerm } from "@/lib/auth";
import { checkImport, IMPORTS } from "@/lib/imports";
import { fmtNumber } from "@/lib/labels";
import { cancel, proceed, remap } from "../actions";

export const metadata: Metadata = { title: "Pratinjau impor" };
export default async function ImportDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ lihat?: string }> }) {
  const { id } = await params, { lihat } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const actor = await requirePerm("participants.import", "imports.approve");
  const d = await asActor(actor, async (db) => { const [r] = await db.select({ j: importJobs, maker: users.name }).from(importJobs).innerJoin(users, eq(users.id, importJobs.makerId)).where(eq(importJobs.id, id)); return r ? { ...r, rows: await checkImport(db, r.j.kind, r.j.rows, r.j.mapping) } : null; });
  if (!d) notFound();
  const { j } = d, spec = IMPORTS[j.kind]!, open = ["preview", "pending_review"].includes(j.status), mine = j.makerId === actor.userId;
  const bad = d.rows.filter((r) => r.errors.length), dup = d.rows.filter((r) => !r.errors.length && r.duplicate), good = d.rows.length - bad.length - dup.length;
  const shown = lihat === "masalah" ? [...bad, ...dup] : d.rows, head = Object.keys(j.rows[0]?.data ?? {});
  return (
    <>
      <PageHead title={spec.title} back={{ href: "/app/impor", label: "Impor data" }} intro={<span className="flex flex-wrap gap-4"><span>{j.fileName}, diunggah {d.maker}</span><Badge value={j.status} /></span>}>{bad.length + dup.length > 0 && open && <a className="btn btn-line" href={`/api/export/impor/${id}`}>Unduh laporan masalah</a>}</PageHead>
      {open && <Panel title="Hasil pemeriksaan"><p className="text-lg"><strong className="text-ok">{fmtNumber(good)} baris siap disimpan</strong>, {fmtNumber(bad.length)} bermasalah, {fmtNumber(dup.length)} duplikat. Baris bermasalah dan duplikat tidak ikut disimpan.</p><p className="hint">{spec.note} Bila satu baris gagal saat penyimpanan, seluruh impor dibatalkan.</p>
        <div className="mt-5 flex flex-wrap gap-2">
          {j.status === "preview" && mine && good > 0 && <ConfirmAction action={proceed.bind(null, id, spec.approval ? "submit" : "apply") as never} fields={{}} trigger={spec.approval ? "Ajukan persetujuan" : `Simpan ${good} baris`} className="btn btn-primary" title={spec.approval ? "Ajukan impor ini?" : "Simpan data ini?"} text={spec.approval ? "Pejabat penyetuju akan memeriksa data sebelum sertifikat historis tersimpan." : `${good} baris akan ditambahkan.`} confirm={spec.approval ? "Ajukan" : "Simpan"} />}
          {j.status === "pending_review" && can(actor, "imports.approve") && !mine && <><ConfirmAction action={proceed.bind(null, id, "approve") as never} fields={{}} trigger={`Setujui dan simpan ${good} baris`} className="btn btn-primary" title="Setujui impor ini?" text="Sertifikat historis langsung dapat diverifikasi publik dan nomornya tidak dapat dipakai ulang." confirm="Setujui" /><ConfirmAction action={proceed.bind(null, id, "reject") as never} fields={{}} trigger="Tolak" className="btn btn-bad" title="Tolak impor ini?" text="Tidak ada data yang disimpan." confirm="Tolak" /></>}
          {mine && <ConfirmAction action={cancel.bind(null, id) as never} fields={{}} trigger="Batalkan impor" className="btn btn-line" title="Batalkan impor ini?" text="Tidak ada data yang disimpan." confirm="Batalkan" />}
        </div></Panel>}
      {j.status === "preview" && mine && <Panel title="Pemetaan kolom" note="Kolom dicocokkan otomatis dari judulnya. Ubah bila ada yang keliru."><ActionForm action={remap.bind(null, id, j.kind)} className="grid gap-5"><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{spec.fields.map((f) => <Select key={f.key} name={f.key} label={`${f.label}${f.required ? " *" : ""}`} value={j.mapping[f.key]} blank="Tidak dipakai" options={head.map((h) => [h, h])} />)}</div><div><Submit className="btn btn-line">Periksa ulang</Submit></div></ActionForm></Panel>}
      <Panel title="Pratinjau baris" flush action={bad.length + dup.length > 0 ? <a className="btn btn-line btn-sm" href={lihat === "masalah" ? `/app/impor/${id}` : `/app/impor/${id}?lihat=masalah`}>{lihat === "masalah" ? "Tampilkan semua" : "Hanya yang bermasalah"}</a> : undefined}>
        <Table rows={shown.slice(0, 100).map((r) => ({ ...r, id: String(r.row) }))} empty="Tidak ada baris." columns={[{ head: "Baris", num: true, cell: (r) => r.row }, { head: "Pemeriksaan", cell: (r) => (r.errors.length ? <span className="text-bad">{r.errors.join("; ")}</span> : r.duplicate ? <span className="text-warn">{r.duplicate}</span> : <span className="text-ok">Siap</span>) }, ...spec.fields.filter((f) => j.mapping[f.key]).map((f) => ({ head: f.label, cell: (r: (typeof shown)[number]) => r.values[f.key] ?? "–" }))]} />
        {shown.length > 100 && <p className="border-t border-line p-5 text-muted">Menampilkan 100 dari {fmtNumber(shown.length)} baris.</p>}
      </Panel>
    </>
  );
}
