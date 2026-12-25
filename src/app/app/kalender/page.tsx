import { and, eq, gte, isNull, lt, ne, sql } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHead, Panel, Select } from "@/components/ui";
import { instructors, trainingBatches, trainingPrograms, trainingSessions } from "@/db/schema";
import { asActor, can, requirePerm } from "@/lib/auth";
import { addDays, today } from "@/lib/labels";
import { refOptions } from "@/lib/records";

export const metadata: Metadata = { title: "Kalender" };
const start = (d: string) => new Date(`${d}T00:00:00+07:00`);
const jkt = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(d);
const hour = (d: Date) => new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).format(d);
export default async function CalendarPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const actor = await requirePerm("batches.read"), q = await searchParams;
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(q.bulan ?? "") ? q.bulan! : today().slice(0, 7);
  const first = `${month}-01`, [y, m] = month.split("-").map(Number) as [number, number], next = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10), prev = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
  const lead = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7, days = Math.round((Date.parse(next) - Date.parse(first)) / 86_400_000);
  const teacher = sql<string>`coalesce(${trainingSessions.instructorId}, ${trainingBatches.instructorId})`;
  const { rows, people } = await asActor(actor, async (db) => ({
    rows: await db.select({ id: trainingSessions.id, topic: trainingSessions.topic, a: trainingSessions.startsAt, b: trainingSessions.endsAt, batchId: trainingBatches.id, title: sql<string>`coalesce(${trainingBatches.title}, ${trainingPrograms.title})`, no: trainingBatches.batchNo, teacher: instructors.name }).from(trainingSessions).innerJoin(trainingBatches, eq(trainingBatches.id, trainingSessions.batchId)).innerJoin(trainingPrograms, eq(trainingPrograms.id, trainingBatches.programId)).leftJoin(instructors, sql`${instructors.id} = ${teacher}`)
      .where(and(isNull(trainingSessions.deletedAt), isNull(trainingBatches.deletedAt), ne(trainingBatches.status, "cancelled"), gte(trainingSessions.startsAt, start(first)), lt(trainingSessions.startsAt, start(next)), q.instruktur && /^[0-9a-f-]{36}$/i.test(q.instruktur) ? sql`${teacher} = ${q.instruktur}` : undefined)).orderBy(trainingSessions.startsAt),
    people: can(actor, "instructors.read") ? await refOptions(db, "instructors") : [],
  }));
  const by = Map.groupBy(rows, (r) => jkt(r.a)), link = (b: string) => `/app/kalender?bulan=${b}${q.instruktur ? `&instruktur=${q.instruktur}` : ""}`;
  const title = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${first}T00:00:00Z`));
  return (
    <>
      <PageHead title={title}><Link className="btn btn-line" href={link(prev)}>Bulan sebelumnya</Link><Link className="btn btn-line" href={link(next.slice(0, 7))}>Bulan berikutnya</Link><a className="btn btn-line" href={`/api/kalender?bulan=${month}`}>Ekspor .ics</a></PageHead>
      {people.length > 0 && <form className="mb-5 flex flex-wrap items-end gap-3"><input type="hidden" name="bulan" value={month} /><Select name="instruktur" label="Jadwal instruktur" value={q.instruktur} options={people} blank="Semua instruktur" /><button className="btn btn-line">Terapkan</button></form>}
      <Panel flush>
        <div className="hidden grid-cols-7 border-b border-line text-sm font-semibold text-muted md:grid">{["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"].map((d) => <span key={d} className="px-3 py-2.5">{d}</span>)}</div>
        <ol className="grid md:grid-cols-7">{Array.from({ length: lead }, (_, i) => <li key={`x${i}`} aria-hidden className="hidden border-b border-r border-line bg-wash md:block" />)}
          {Array.from({ length: days }, (_, i) => { const day = addDays(first, i), items = by.get(day) ?? []; return (
            <li key={day} className={`min-h-28 border-b border-line p-2.5 md:border-r ${items.length ? "" : "hidden md:block"}`}><span className={`inline-grid size-8 place-items-center text-sm font-semibold ${day === today() ? "rounded-full bg-navy text-white" : "text-muted"}`}>{i + 1}</span>
              <ul className="mt-1 grid gap-1.5">{items.map((r) => <li key={r.id}><Link href={`/app/kelas/${r.batchId}`} className="block border-l-3 border-amber pl-2 text-sm leading-snug hover:underline"><span className="text-muted">{hour(r.a)}–{hour(r.b)}</span><span className="block font-semibold [overflow-wrap:anywhere]">{r.title}</span><span className="block text-muted">{r.topic}{r.teacher ? `, ${r.teacher}` : ""}</span></Link></li>)}</ul></li>); })}</ol>
        {rows.length === 0 && <p className="p-6 text-center text-muted">Tidak ada sesi pada bulan ini.</p>}
      </Panel>
    </>
  );
}
