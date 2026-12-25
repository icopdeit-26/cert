import { and, count, ilike, isNull, or, sql } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Filters, PageHead, PAGE_SIZE, Pager, Panel, Select, Table } from "@/components/ui";
import { users } from "@/db/schema";
import { asActor, requirePerm } from "@/lib/auth";
import { fmtDateTime } from "@/lib/labels";
import { PERMISSIONS, ROLES, type Permission } from "@/lib/rbac";

export const metadata: Metadata = { title: "Pengguna dan peran" };
export default async function UsersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const actor = await requirePerm("users.write"), q = await searchParams, page = Math.max(1, Number(q.hal) || 1);
  const like = q.q ? `%${q.q.replace(/[%_\\]/g, "\\$&")}%` : null;
  const where = and(isNull(users.deletedAt), like ? or(ilike(users.name, like), ilike(users.email, like)) : undefined, q.peran ? sql`exists (select 1 from user_roles r where r.user_id = ${users.id} and r.role_code = ${q.peran})` : undefined);
  const { rows, total } = await asActor(actor, async (db) => ({ rows: await db.select({ id: users.id, name: users.name, email: users.email, status: users.status, mfa: users.mfaEnabledAt, last: users.lastLoginAt, roles: sql<string>`(select string_agg(o.name, ', ' order by o.name) from user_roles r join roles o on o.code = r.role_code where r.user_id = ${users.id})` }).from(users).where(where).orderBy(users.name).limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE), total: (await db.select({ n: count() }).from(users).where(where))[0]!.n }));
  const staff = Object.values(ROLES).filter((r) => r.scope !== "corporate" && r.scope !== "participant");
  return (
    <>
      <PageHead title="Pengguna dan peran" intro="Super Administrator mengelola akses, tetapi tidak dapat mengajukan, memeriksa, atau menyetujui sertifikat."><Link className="btn btn-primary" href="/app/pengguna/baru">Undang pengguna</Link></PageHead>
      <Panel flush><Filters q={q.q} placeholder="Nama atau email"><Select name="peran" label="Peran" value={q.peran} blank="Semua" options={Object.entries(ROLES).map(([k, r]) => [k, r.name])} /></Filters>
        <Table rows={rows} empty="Tidak ada pengguna yang cocok." columns={[{ head: "Nama", cell: (r) => <><Link className="font-semibold text-royal hover:underline" href={`/app/pengguna/${r.id}`}>{r.name}</Link><span className="block text-sm text-muted">{r.email}</span></> }, { head: "Peran", cell: (r) => r.roles ?? "–" }, { head: "Dua langkah", cell: (r) => (r.mfa ? <span className="badge text-ok">Aktif</span> : <span className="badge text-warn">Belum aktif</span>) }, { head: "Terakhir masuk", cell: (r) => fmtDateTime(r.last) }, { head: "Status", cell: (r) => <Badge value={r.status} /> }]} /><Pager page={page} total={total} params={q} path="/app/pengguna" /></Panel>
      <Panel title="Matriks izin" note="Peran korporasi dan peserta tidak memiliki izin staf; datanya dibatasi langsung oleh Row Level Security." flush><div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label="Matriks izin, geser untuk melihat peran lain"><table className="w-full text-sm"><thead><tr><th scope="col" className="sticky left-0 bg-white p-3 text-left">Izin</th>{staff.map((r) => <th key={r.name} scope="col" className="min-w-24 p-3 text-left align-bottom font-semibold">{r.name}</th>)}</tr></thead><tbody>{(Object.entries(PERMISSIONS) as [Permission, string][]).map(([p, d]) => <tr key={p} className="border-t border-line"><th scope="row" className="sticky left-0 min-w-56 bg-white p-3 text-left font-normal">{d}</th>{staff.map((r) => <td key={r.name} className="p-3">{(r.permissions as Permission[]).includes(p) ? <span className="badge text-royal"><span className="sr-only">Ya</span></span> : <span className="sr-only">Tidak</span>}</td>)}</tr>)}</tbody></table></div></Panel>
    </>
  );
}
