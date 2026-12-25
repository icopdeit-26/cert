import { count, desc, eq, sql } from "drizzle-orm";
import type { Metadata } from "next";
import { ActionForm, ConfirmAction, Submit } from "@/components/forms";
import { Badge, PageHead, PAGE_SIZE, Pager, Panel, Table, Tabs } from "@/components/ui";
import { jobs, notifications } from "@/db/schema";
import { asActor, requirePerm } from "@/lib/auth";
import { env } from "@/lib/env";
import { fmtDateTime, label } from "@/lib/labels";
import { retry, runNow } from "./actions";

export const metadata: Metadata = { title: "Notifikasi dan pekerjaan" };
const TYPES: Record<string, string> = { "email.send": "Kirim email", "certificate.issue": "Terbitkan sertifikat", "daily.scan": "Pemeriksaan harian" };
export default async function QueuePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const actor = await requirePerm("notifications.write"), q = await searchParams, page = Math.max(1, Number(q.hal) || 1), status = q.status ?? "";
  const where = status ? eq(jobs.status, status) : undefined;
  const d = await asActor(actor, async (db) => ({ rows: await db.select({ id: jobs.id, j: jobs, to: notifications.recipientEmail, subject: notifications.subject }).from(jobs).leftJoin(notifications, sql`${jobs.type} = 'email.send' and ${notifications.id} = (${jobs.payload}->>'notificationId')::uuid`).where(where).orderBy(desc(jobs.createdAt)).limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE), total: (await db.select({ n: count() }).from(jobs).where(where))[0]!.n }));
  return (
    <>
      <PageHead title="Notifikasi dan pekerjaan" intro="Email dan pekerjaan otomatis dicoba ulang sampai lima kali dengan jeda yang makin panjang."><ActionForm action={runNow as never} className="grid gap-2"><Submit className="btn btn-line">Jalankan antrean sekarang</Submit></ActionForm></PageHead>
      {!env.smtp() && <p className="notice notice-warn mb-6">SMTP belum diatur, jadi email ditahan dan tidak terkirim. Isi SMTP_HOST, SMTP_FROM, SMTP_USER, dan SMTP_PASSWORD pada server. Email yang tertahan terkirim otomatis setelahnya.</p>}
      <Tabs current={status} items={["", "queued", "held", "done", "dead"].map((s) => ({ key: s, label: s ? label(s) : "Semua", href: s ? `/app/antrean?status=${s}` : "/app/antrean" }))} />
      <Panel flush><Table rows={d.rows} empty="Tidak ada pekerjaan pada kelompok ini." columns={[{ head: "Pekerjaan", cell: (r) => <><span className="font-semibold">{TYPES[r.j.type] ?? r.j.type}</span>{r.to && <span className="block text-sm text-muted">{r.subject}, ke {r.to}</span>}</> }, { head: "Dibuat", cell: (r) => fmtDateTime(r.j.createdAt) }, { head: "Percobaan", num: true, cell: (r) => r.j.attempts }, { head: "Status", cell: (r) => <><Badge value={r.j.status} />{r.j.lastError && <span className="block text-sm text-muted">{r.j.lastError}</span>}</> }, { head: "", cell: (r) => (r.j.status === "dead" ? <ConfirmAction action={retry} fields={{ id: r.id }} trigger="Coba lagi" title="Jadwalkan ulang?" text="Pekerjaan masuk antrean kembali dengan lima kesempatan baru." confirm="Jadwalkan" /> : null) }]} /><Pager page={page} total={d.total} params={q} path="/app/antrean" /></Panel>
    </>
  );
}
