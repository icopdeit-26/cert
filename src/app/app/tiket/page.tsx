import { and, count, desc, eq, ilike, inArray, or } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Filters, PageHead, PAGE_SIZE, Pager, Panel, Select, Table } from "@/components/ui";
import { corporateClients, participants, serviceTickets } from "@/db/schema";
import { asActor, requirePerm } from "@/lib/auth";
import { fmtDateTime, label } from "@/lib/labels";

export const metadata: Metadata = { title: "Tiket layanan" };
export default async function Tickets({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const actor = await requirePerm("tickets.read"), q = await searchParams, page = Math.max(1, Number(q.hal) || 1), like = q.q ? `%${q.q.replace(/[%_\\]/g, "\\$&")}%` : null;
  const where = and(like ? or(ilike(serviceTickets.ticketNo, like), ilike(serviceTickets.subject, like)) : undefined, q.status === "semua" ? undefined : q.status ? eq(serviceTickets.status, q.status) : inArray(serviceTickets.status, ["open", "in_progress"]));
  const d = await asActor(actor, async (db) => ({ rows: await db.select({ id: serviceTickets.id, t: serviceTickets, p: participants.fullName, c: corporateClients.name }).from(serviceTickets).leftJoin(participants, eq(participants.id, serviceTickets.participantId)).leftJoin(corporateClients, eq(corporateClients.id, serviceTickets.clientId)).where(where).orderBy(serviceTickets.dueAt, desc(serviceTickets.createdAt)).limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE), total: (await db.select({ n: count() }).from(serviceTickets).where(where))[0]!.n }));
  const now = new Date();
  return (
    <><PageHead title="Tiket layanan" intro="Tiket diurutkan dari tenggat terdekat." />
      <Panel flush><Filters q={q.q} placeholder="Nomor atau judul"><Select name="status" label="Status" value={q.status} blank="Terbuka dan diproses" options={[["semua", "Semua"], ...["open", "in_progress", "resolved", "rejected"].map((s) => [s, s === "open" ? "Baru" : label(s)] as [string, string])]} /></Filters>
        <Table rows={d.rows} empty="Tidak ada tiket pada kelompok ini." columns={[{ head: "Tiket", cell: (r) => <><Link className="font-semibold text-royal hover:underline" href={`/app/tiket/${r.id}`}>{r.t.subject}</Link><span className="block text-sm text-muted">{r.t.ticketNo}</span></> }, { head: "Dari", cell: (r) => r.p ?? r.c ?? "–" }, { head: "Jenis", cell: (r) => label(r.t.kind) }, { head: "Tenggat", cell: (r) => (r.t.dueAt && r.t.dueAt < now && !r.t.resolvedAt ? <span className="font-semibold text-bad">Lewat, {fmtDateTime(r.t.dueAt)}</span> : fmtDateTime(r.t.dueAt)) }, { head: "Status", cell: (r) => (r.t.status === "open" ? <span className="badge text-warn">Baru</span> : <Badge value={r.t.status} />) }]} /><Pager page={page} total={d.total} params={q} path="/app/tiket" /></Panel></>
  );
}
