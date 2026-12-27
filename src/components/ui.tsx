import Link from "next/link";
import { label, tone } from "@/lib/labels";

export function Badge({ value }: { value: string }) {
  return <span className={`badge ${tone(value)}`}>{label(value)}</span>;
}
export function PageHead({ title, intro, children, back }: { title: string; intro?: React.ReactNode; children?: React.ReactNode; back?: { href: string; label: string } }) {
  return (
    <header className="page-heading mb-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0 max-w-3xl">
        {back && <Link href={back.href} className="mb-1.5 inline-block text-sm font-semibold text-royal hover:underline">← {back.label}</Link>}
        <h1 className="text-[1.85rem] sm:text-[2.35rem]">{title}</h1>
        {intro && <div className="mt-1.5 text-muted">{intro}</div>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </header>
  );
}
export function Panel({ title, note, action, children, flush }: { title?: string; note?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; flush?: boolean }) {
  return (
    <section className="panel mb-6">
      {title && <div className="panel-head"><div><h2 className="text-xl">{title}</h2>{note && <p className="text-sm text-muted">{note}</p>}</div>{action}</div>}
      <div className={flush ? "" : "p-5"}>{children}</div>
    </section>
  );
}
export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="px-5 py-10 text-center text-sm text-muted">{children}</p>;
}
export type Column<T> = { head: string; cell: (row: T) => React.ReactNode; num?: boolean };
export function Table<T extends { id: string }>({ rows, columns, empty }: { rows: T[]; columns: Column<T>[]; empty: React.ReactNode }) {
  if (rows.length === 0) return <Empty>{empty}</Empty>;
  const size = columns.length <= 4 ? "t-few" : columns.length <= 6 ? "t-some" : "t-many";
  return (
    <div className="table-box" {...(columns.length > 8 ? { tabIndex: 0, role: "region", "aria-label": "Tabel, geser untuk melihat kolom lain" } : {})}>
    <table className={`table ${size}`}>
      <thead><tr>{columns.map((c, i) => <th key={i} scope="col" className={c.num ? "num" : ""}>{c.head}</th>)}</tr></thead>
      <tbody>{rows.map((r) => <tr key={r.id}>{columns.map((c, i) => <td key={i} data-label={c.head} className={c.num ? "num" : ""}><div className="min-w-0">{c.cell(r)}</div></td>)}</tr>)}</tbody>
    </table>
    </div>
  );
}
export function Facts({ items }: { items: [string, React.ReactNode][] }) {
  return <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">{items.map(([k, v]) => <div key={k}><dt className="text-sm text-muted">{k}</dt><dd className="font-medium [overflow-wrap:anywhere]">{v || "–"}</dd></div>)}</dl>;
}
export const PAGE_SIZE = 25;
export function Pager({ page, total, params, path }: { page: number; total: number; params: Record<string, string | undefined>; path: string }) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const href = (p: number) => `${path}?${new URLSearchParams(Object.entries({ ...params, hal: String(p) }).filter((e): e is [string, string] => Boolean(e[1])))}`;
  return (
    <nav aria-label="Halaman" className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3 text-sm text-muted">
      <span>{total === 0 ? "Tidak ada data" : `${(page - 1) * PAGE_SIZE + 1}–${Math.min(total, page * PAGE_SIZE)} dari ${total}`}</span>
      {pages > 1 && <span className="flex gap-2">
        {page > 1 && <Link className="btn btn-line btn-sm" href={href(page - 1)}>Sebelumnya</Link>}
        {page < pages && <Link className="btn btn-line btn-sm" href={href(page + 1)}>Berikutnya</Link>}
      </span>}
    </nav>
  );
}
export function Filters({ q, placeholder, children }: { q?: string; placeholder: string; children?: React.ReactNode }) {
  return (
    <form method="get" role="search" className="flex flex-wrap items-end gap-3 border-b border-line px-5 py-4">
      <div className="min-w-52 flex-1"><label className="label" htmlFor="q">Cari</label><input id="q" name="q" type="search" defaultValue={q} placeholder={placeholder} className="input" /></div>
      {children}
      <button className="btn btn-line">Terapkan</button>
    </form>
  );
}
export function Select({ name, label: text, value, options, blank }: { name: string; label: string; value?: string; options: [string, string][]; blank?: string }) {
  return <div className="min-w-40"><label className="label" htmlFor={name}>{text}</label><select id={name} name={name} defaultValue={value ?? ""} className="input">{blank !== undefined && <option value="">{blank}</option>}{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>;
}
export function Field({ label: text, name, hint, required, ...rest }: { label: string; name: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return <div><label className="label" htmlFor={name}>{text}{required && <span className="text-ember"> *</span>}</label><input id={name} name={name} required={required} className="input" aria-describedby={hint ? `${name}-hint` : undefined} {...rest} />{hint && <p id={`${name}-hint`} className="hint">{hint}</p>}</div>;
}
export function Tabs({ items, current }: { items: { href: string; label: string; key: string }[]; current: string }) {
  return <nav aria-label="Bagian" className="mb-6 flex overflow-x-auto border-b border-line">{items.map((t) => <Link key={t.key} href={t.href} className="tab" aria-current={t.key === current ? "page" : undefined}>{t.label}</Link>)}</nav>;
}
export function Brand({ light }: { light?: boolean }) {
  return <span className="inline-flex items-center gap-2.5"><img src="/brand/rti-emblem.png" alt="" width={30} height={37} /><span className="leading-tight"><span className={`block text-lg font-extrabold tracking-tight ${light ? "text-white" : "text-navy"}`}>RTI CERT</span><span className={`block text-xs ${light ? "text-white/75" : "text-muted"}`}>RTI Institute</span></span></span>;
}
