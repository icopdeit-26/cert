import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Cell } from "@/components/record-cell";
import { Filters, PageHead, Pager, Panel, Select, Table } from "@/components/ui";
import { asActor, can, requirePerm } from "@/lib/auth";
import { listRecords, refLabels, refOptions, visibleFields } from "@/lib/records";
import { optionLabel, RESOURCES } from "@/lib/resources";

type Props = { params: Promise<{ resource: string }>; searchParams: Promise<Record<string, string | undefined>> };
export async function generateMetadata({ params }: Props): Promise<Metadata> { return { title: RESOURCES[(await params).resource]?.title }; }
export default async function ResourceList({ params, searchParams }: Props) {
  const { resource } = await params, query = await searchParams;
  const def = RESOURCES[resource];
  if (!def) notFound();
  const actor = await requirePerm(def.read);
  const page = Math.max(1, Number(query.hal) || 1);
  const fields = visibleFields(def, actor), shown = fields.filter((f) => f.list), filters = fields.filter((f) => f.filter);
  const data = await asActor(actor, async (db) => {
    const { rows, total } = await listRecords(db, actor, resource, { q: query.q, page, where: Object.fromEntries(filters.map((f) => [f.name, query[f.name]])) });
    const options: Record<string, [string, string][]> = {};
    for (const f of filters) options[f.name] = f.type === "ref" ? await refOptions(db, f.ref!) : f.options!.map((o) => [o, optionLabel(f, o)]);
    return { rows, total, refs: await refLabels(db, def, rows, shown), options };
  });
  const base = def.detailPath ?? `/app/data/${resource}`;
  const exportQuery = new URLSearchParams(Object.entries(query).filter((e): e is [string, string] => Boolean(e[1]) && e[0] !== "hal"));
  return (
    <>
      <PageHead title={def.title} intro={def.intro}>
        <a className="btn btn-line" href={`/api/export/data/${resource}?${exportQuery}`}>Unduh Excel</a>
        {can(actor, def.write) && <Link className="btn btn-primary" href={`/app/data/${resource}/baru`}>Tambah {def.one}</Link>}
      </PageHead>
      <Panel flush>
        {(def.search.length > 0 || filters.length > 0) && <Filters q={query.q} placeholder={def.search.length ? "Kata kunci" : "Tidak tersedia"}>{filters.map((f) => <Select key={f.name} name={f.name} label={f.label} value={query[f.name]} options={data.options[f.name]!} blank="Semua" />)}</Filters>}
        <Table rows={data.rows} empty={query.q ? "Tidak ada data yang cocok dengan pencarian ini." : `Belum ada ${def.one}.`}
          columns={[...shown.map((f, i) => ({ head: f.label, num: ["number", "money"].includes(f.type), cell: (r: (typeof data.rows)[number]) => (i === 0 ? <Link className="font-semibold text-royal hover:underline" href={`${base}/${r.id}`}><Cell field={f} value={r[f.name]} refs={data.refs} /></Link> : <Cell field={f} value={r[f.name]} refs={data.refs} />) }))]} />
        <Pager page={page} total={data.total} params={query} path={`/app/data/${resource}`} />
      </Panel>
    </>
  );
}
