import { and, count, desc, eq, ilike, or, sql } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { Filters, PageHead, PAGE_SIZE, Pager, Panel, Table, Tabs } from "@/components/ui";
import { auditLogs, securityEvents, users } from "@/db/schema";
import { asActor, requirePerm } from "@/lib/auth";
import { fmtDateTime, fmtNumber } from "@/lib/labels";

export const metadata: Metadata = { title: "Jejak audit" };
export default async function AuditPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const actor = await requirePerm("audit.read"), q = await searchParams, page = Math.max(1, Number(q.hal) || 1), security = q.bagian === "keamanan";
  const like = q.q ? `%${q.q.replace(/[%_\\]/g, "\\$&")}%` : null;
  const d = await asActor(actor, async (db) => {
    const [chain] = (await db.execute<{ checked: string; broken_at: string | null }>(sql`select * from verify_audit_chain()`)).rows;
    if (security) { const where = and(like ? ilike(securityEvents.kind, like) : undefined); return { chain: chain!, total: (await db.select({ n: count() }).from(securityEvents).where(where))[0]!.n, logs: [], events: await db.select({ id: securityEvents.id, e: securityEvents, user: users.name }).from(securityEvents).leftJoin(users, eq(users.id, securityEvents.userId)).where(where).orderBy(desc(securityEvents.createdAt)).limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE) }; }
    const where = like ? or(ilike(auditLogs.action, like), ilike(auditLogs.actorLabel, like), ilike(auditLogs.entity, like), ilike(auditLogs.entityId, like)) : undefined;
    return { chain: chain!, total: (await db.select({ n: count() }).from(auditLogs).where(where))[0]!.n, logs: await db.select().from(auditLogs).where(where).orderBy(desc(auditLogs.seq)).limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE), events: [] };
  });
  return (
    <>
      <PageHead title="Jejak audit" intro="Setiap catatan memuat hash catatan sebelumnya, sehingga perubahan atau penghapusan di tengah rantai akan terdeteksi." />
      <p className={`notice mb-6 ${d.chain.broken_at ? "notice-bad" : "notice-ok"}`}>{d.chain.broken_at ? `Rantai audit tidak cocok mulai catatan nomor ${d.chain.broken_at}. Hentikan perubahan data dan hubungi penanggung jawab keamanan.` : `Rantai audit utuh. ${fmtNumber(Number(d.chain.checked))} catatan sudah diperiksa.`}</p>
      <Tabs current={security ? "keamanan" : "aktivitas"} items={[{ key: "aktivitas", label: "Aktivitas", href: "/app/audit" }, { key: "keamanan", label: "Peristiwa keamanan", href: "/app/audit?bagian=keamanan" }]} />
      <Panel flush><Filters q={q.q} placeholder={security ? "Jenis peristiwa" : "Pelaku, tindakan, atau ID"}>{security && <input type="hidden" name="bagian" value="keamanan" />}</Filters>
        {security ? <Table rows={d.events} empty="Belum ada peristiwa keamanan." columns={[{ head: "Waktu", cell: (r) => fmtDateTime(r.e.createdAt) }, { head: "Peristiwa", cell: (r) => <code>{r.e.kind}</code> }, { head: "Tingkat", cell: (r) => ({ info: "Informasi", warning: "Peringatan", critical: "Kritis" })[r.e.severity] ?? r.e.severity }, { head: "Akun", cell: (r) => r.user ?? "–" }, { head: "Keterangan", cell: (r) => r.e.detail ?? "–" }]} />
          : <Table rows={d.logs.map((l) => ({ ...l, id: String(l.seq) }))} empty="Tidak ada catatan yang cocok." columns={[{ head: "No.", num: true, cell: (r) => r.seq }, { head: "Waktu", cell: (r) => fmtDateTime(r.at) }, { head: "Pelaku", cell: (r) => r.actorLabel }, { head: "Tindakan", cell: (r) => <code>{r.action}</code> }, { head: "Objek", cell: (r) => <><span>{r.entity}</span>{r.entityId && <span className="block text-xs text-muted [overflow-wrap:anywhere]">{r.entityId}</span>}</> }, { head: "Rincian", cell: (r) => (Object.keys(r.detail as object).length ? <code className="text-xs [overflow-wrap:anywhere]">{JSON.stringify(r.detail)}</code> : "–") }]} />}
        <Pager page={page} total={d.total} params={q} path="/app/audit" /></Panel>
      <p className="text-sm text-muted">Peran yang dapat membuka halaman ini diatur pada <Link href="/app/pengguna" className="font-semibold text-royal">Pengguna dan peran</Link>.</p>
    </>
  );
}
