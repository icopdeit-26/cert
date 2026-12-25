import type { Metadata } from "next";
import Link from "next/link";
import { PageHead, Panel, Select, Table } from "@/components/ui";
import { asActor, can, requirePerm } from "@/lib/auth";
import { fmtNumber, fmtRange, label } from "@/lib/labels";
import { readPeriod, REPORTS } from "@/lib/metrics";
import { refOptions } from "@/lib/records";

export const metadata: Metadata = { title: "Laporan" };
export default async function ReportPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const actor = await requirePerm("reports.read"), q = await searchParams, period = readPeriod(q);
  const key = q.laporan && Object.hasOwn(REPORTS, q.laporan) ? q.laporan : "pelaksanaan", report = REPORTS[key]!;
  const { rows, categories, programs, clients } = await asActor(actor, async (db) => ({ rows: await report.run(db, period), categories: await refOptions(db, "categories"), programs: await refOptions(db, "programs"), clients: can(actor, "clients.read") ? await refOptions(db, "clients") : [] }));
  const qs = new URLSearchParams(Object.entries(q).filter((e): e is [string, string] => Boolean(e[1]) && e[0] !== "laporan")).toString();
  return (
    <>
      <PageHead title="Laporan" intro="Angka dihitung langsung dari data operasional dan memakai saringan yang sama dengan dasbor."><a className="btn btn-primary" href={`/api/export/laporan/${key}?${qs}`}>Unduh Excel</a></PageHead>
      <nav aria-label="Jenis laporan" className="mb-5 flex flex-wrap gap-2">{Object.entries(REPORTS).map(([k, r]) => <Link key={k} href={`/app/laporan?laporan=${k}&${qs}`} aria-current={k === key ? "page" : undefined} className={`btn btn-sm ${k === key ? "btn-primary" : "btn-line"}`}>{r.title}</Link>)}</nav>
      <Panel title={report.title} note={`${report.note} Periode ${fmtRange(period.from, period.to)}.`} flush>
        <form className="flex flex-wrap items-end gap-3 border-b border-line p-5"><input type="hidden" name="laporan" value={key} /><div><label className="label" htmlFor="dari">Dari</label><input id="dari" name="dari" type="date" className="input" defaultValue={period.from} /></div><div><label className="label" htmlFor="sampai">Sampai</label><input id="sampai" name="sampai" type="date" className="input" defaultValue={period.to} /></div>{key !== "sertifikat" && <><Select name="kategori" label="Kategori" value={q.kategori} options={categories} blank="Semua" /><div className="max-w-60"><Select name="program" label="Program" value={q.program} options={programs} blank="Semua" /></div>{clients.length > 0 && <div className="max-w-60"><Select name="perusahaan" label="Perusahaan" value={q.perusahaan} options={clients} blank="Semua" /></div>}</>}<button className="btn btn-line">Terapkan</button></form>
        <Table rows={rows.slice(0, 100).map((r, i) => ({ id: String(i), r }))} empty="Tidak ada data pada periode ini." columns={report.head.map((h, i) => ({ head: h, num: rows.some((r) => typeof r[i] === "number"), cell: (x: { r: (string | number | null)[] }) => { const v = x.r[i]; return v == null ? "–" : typeof v === "number" ? fmtNumber(v, 2) : /^[a-z_]+$/.test(v) ? label(v) : v; } }))} />
        {rows.length > 100 && <p className="border-t border-line p-5 text-muted">Menampilkan 100 dari {rows.length} baris. Unduh Excel untuk melihat semuanya.</p>}
      </Panel>
    </>
  );
}
