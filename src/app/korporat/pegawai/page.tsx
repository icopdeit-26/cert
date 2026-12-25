import { and, count, ilike, isNull, or } from "drizzle-orm";
import type { Metadata } from "next";
import { ActionForm, Submit } from "@/components/forms";
import { Badge, Field, Filters, PageHead, PAGE_SIZE, Pager, Panel, Table } from "@/components/ui";
import { participants } from "@/db/schema";
import { asActor, requireActor } from "@/lib/auth";
import { addEmployee, uploadEmployees } from "../actions";

export const metadata: Metadata = { title: "Pegawai" };
export default async function Employees({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const actor = await requireActor("corporate"), q = await searchParams, page = Math.max(1, Number(q.hal) || 1), like = q.q ? `%${q.q.replace(/[%_\\]/g, "\\$&")}%` : null;
  const where = and(isNull(participants.deletedAt), like ? or(ilike(participants.fullName, like), ilike(participants.email, like)) : undefined);
  const d = await asActor(actor, async (db) => ({ rows: await db.select().from(participants).where(where).orderBy(participants.fullName).limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE), total: (await db.select({ n: count() }).from(participants).where(where))[0]!.n }));
  return (
    <>
      <PageHead title="Pegawai" />
      <Panel flush><Filters q={q.q} placeholder="Nama atau email" /><Table rows={d.rows} empty="Belum ada pegawai." columns={[{ head: "Nama", cell: (r) => <span className="font-semibold">{r.fullName}</span> }, { head: "Email", cell: (r) => r.email }, { head: "Jabatan", cell: (r) => r.position ?? "–" }, { head: "Status", cell: (r) => <Badge value={r.status} /> }]} /><Pager page={page} total={d.total} params={q} path="/korporat/pegawai" /></Panel>
      <div className="grid gap-6 lg:grid-cols-2"><Panel title="Tambah pegawai"><ActionForm action={addEmployee} clear className="grid gap-4"><Field label="Nama lengkap sesuai sertifikat" name="fullName" required /><Field label="Email" name="email" type="email" required /><Field label="Telepon" name="phone" type="tel" /><Field label="Jabatan" name="position" /><div><Submit>Tambah pegawai</Submit></div></ActionForm></Panel>
        <Panel title="Unggah daftar"><ActionForm action={uploadEmployees} clear className="grid gap-4"><div><label className="label" htmlFor="file">Berkas Excel atau CSV</label><input id="file" name="file" type="file" accept=".xlsx,.csv" required className="input" /><p className="hint">Judul kolom: Nama lengkap, Email, Telepon, Jabatan. Bila ada baris yang salah, tidak ada data yang disimpan.</p></div><div><Submit className="btn btn-line">Unggah</Submit></div></ActionForm></Panel></div>
    </>
  );
}
