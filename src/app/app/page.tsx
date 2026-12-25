import { and, eq, gte, inArray, isNull, sql, type SQL } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHead, Panel, Select, Table, Badge } from "@/components/ui";
import { certificateRenewals, certificationApplications, enrollments, importJobs, jobs, serviceTickets, trainingBatches, trainingPrograms, trainingSessions } from "@/db/schema";
import { asActor, can, requireActor } from "@/lib/auth";
import { fmtDateTime, fmtMoney, fmtNumber, fmtRange, today } from "@/lib/labels";
import { kpis, readPeriod } from "@/lib/metrics";
import { refOptions } from "@/lib/records";

export const metadata: Metadata = { title: "Beranda" };
const pct = (a: number, b: number) => (b ? `${fmtNumber((a / b) * 100, 1)}%` : "Belum ada data");
export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const actor = await requireActor("staff", "delivery"), query = await searchParams, period = readPeriod(query);
  const d = await asActor(actor, async (db) => {
    const c = async (where: SQL | undefined, table: PgTable) => (await db.select({ n: sql<number>`count(*)::int` }).from(table).where(where))[0]!.n;
    const staff = actor.scope === "staff";
    const [waiting] = staff && can(actor, "enrollments.approve") ? await db.select({ id: enrollments.batchId }).from(enrollments).innerJoin(trainingBatches, eq(trainingBatches.id, enrollments.batchId)).where(inArray(enrollments.status, ["pending", "waitlisted"])).orderBy(trainingBatches.startsOn).limit(1) : [];
    const todo = [
      staff && can(actor, "enrollments.approve") && { n: await c(inArray(enrollments.status, ["pending", "waitlisted"]), enrollments), text: "pendaftaran menunggu keputusan", href: waiting ? `/app/kelas/${waiting.id}?bagian=peserta` : "/app/data/batches" },
      staff && can(actor, "certification.check") && { n: await c(eq(certificationApplications.status, "pending_check"), certificationApplications), text: "pengajuan sertifikat menunggu pemeriksaan", href: "/app/sertifikasi?tahap=pending_check" },
      staff && can(actor, "certification.approve") && { n: await c(eq(certificationApplications.status, "pending_approval"), certificationApplications), text: "pengajuan sertifikat menunggu persetujuan Anda", href: "/app/sertifikasi?tahap=pending_approval" },
      staff && can(actor, "certification.issue") && { n: await c(eq(certificationApplications.status, "approved"), certificationApplications), text: "sertifikat siap diterbitkan", href: "/app/sertifikasi?tahap=approved" },
      staff && can(actor, "certification.submit") && { n: await c(eq(certificationApplications.status, "rejected"), certificationApplications), text: "pengajuan ditolak dan perlu diperbaiki", href: "/app/sertifikasi?tahap=rejected" },
      staff && can(actor, "certification.submit") && { n: await c(eq(certificateRenewals.status, "requested"), certificateRenewals), text: "permintaan perpanjangan dari peserta", href: "/app/sertifikat" },
      staff && can(actor, "imports.approve") && { n: await c(eq(importJobs.status, "pending_review"), importJobs), text: "impor data menunggu persetujuan", href: "/app/impor" },
      staff && can(actor, "tickets.write") && { n: await c(inArray(serviceTickets.status, ["open", "in_progress"]), serviceTickets), text: "tiket layanan terbuka", href: "/app/tiket" },
      staff && can(actor, "notifications.write") && { n: await c(eq(jobs.status, "dead"), jobs), text: "pekerjaan otomatis gagal permanen", href: "/app/antrean?status=dead" },
      can(actor, "attendance.write") && { n: await c(and(isNull(trainingSessions.deletedAt), isNull(trainingSessions.attendanceValidatedAt), sql`${trainingSessions.endsAt} < now()`, sql`exists (select 1 from training_batches b where b.id = ${trainingSessions.batchId} and b.status not in ('closed','cancelled'))`), trainingSessions), text: "sesi selesai yang kehadirannya belum divalidasi", href: "/app/data/batches?status=running" },
    ].filter((x): x is { n: number; text: string; href: string } => Boolean(x) && (x as { n: number }).n > 0);
    const next = await db.select({ id: trainingBatches.id, no: trainingBatches.batchNo, title: sql<string>`coalesce(${trainingBatches.title}, ${trainingPrograms.title})`, a: trainingBatches.startsOn, b: trainingBatches.endsOn, status: trainingBatches.status, seats: sql<number>`(select count(*)::int from enrollments e where e.batch_id = ${trainingBatches.id} and e.status in ('confirmed','completed'))`, capacity: trainingBatches.capacity })
      .from(trainingBatches).innerJoin(trainingPrograms, eq(trainingPrograms.id, trainingBatches.programId)).where(and(isNull(trainingBatches.deletedAt), inArray(trainingBatches.status, ["planned", "open", "running"]), actor.scope === "delivery" ? undefined : gte(trainingBatches.endsOn, sql`${today()}::date - 7`))).orderBy(trainingBatches.startsOn).limit(8);
    const k = can(actor, "reports.read") ? { data: await kpis(db, period), categories: await refOptions(db, "categories"), programs: await refOptions(db, "programs"), clients: can(actor, "clients.read") ? await refOptions(db, "clients") : [], instructors: can(actor, "instructors.read") ? await refOptions(db, "instructors") : [] } : null;
    return { todo, next, k };
  });
  const k = d.k?.data, qs = new URLSearchParams(Object.entries(query).filter((e): e is [string, string] => Boolean(e[1]))).toString();
  const ledger: [string, [string, string, string?][]][] = k ? [
    ["Pelatihan", [["Kelas terlaksana", fmtNumber(k.held), "pelaksanaan"], ["Kelas mendatang pada periode ini", fmtNumber(k.upcoming), "pelaksanaan"], ["Tingkat penyelesaian", pct(k.finished, k.enrolled), "peserta"], ["Tingkat kehadiran", pct(k.present, k.sessionsDue), "kehadiran"], ["Kelulusan ujian akhir", pct(k.passed, k.scored), "asesmen"], ["Total jam belajar", fmtNumber(k.hours), "peserta"]]],
    ["Sertifikasi", [["Sertifikat terbit", fmtNumber(k.issued), "sertifikat"], ["Menunggu persetujuan", fmtNumber(k.awaiting)], ["Berakhir dalam 90 hari", fmtNumber(k.expiring), "sertifikat"], ["Dicabut", fmtNumber(k.revoked), "sertifikat"], ["Pengajuan sampai terbit", k.turnaroundHours === null ? "Belum ada data" : `${fmtNumber(k.turnaroundHours, 1)} jam`], ["Kelas ditutup sampai terbit", k.adminHours === null ? "Belum ada data" : `${fmtNumber(k.adminHours, 1)} jam`]]],
    ["Pelanggan", [["Kepuasan peserta", k.satisfaction === null ? "Belum ada data" : `${fmtNumber(k.satisfaction, 2)} dari 5`, "efektivitas"], ["Net Promoter Score", k.responses ? fmtNumber(((k.promoters - k.detractors) / k.responses) * 100, 0) : "Belum ada data", "efektivitas"], ["Perusahaan yang kembali", pct(k.repeatClients, k.clientsServed), "korporasi"], ["Pendapatan terekonsiliasi", fmtMoney(k.revenue)], ["Referensi belum direkonsiliasi", fmtNumber(k.unreconciled)]]],
    ["Sumber daya", [["Peserta aktif", fmtNumber(k.participants)], ["Pelanggan korporasi", fmtNumber(k.clients)], ["Program terbit", fmtNumber(k.programs)], ["Instruktur aktif", fmtNumber(k.instructors)], ["Hari mengajar per instruktur", k.instructors ? fmtNumber(k.teachingDays / k.instructors, 1) : "Belum ada data", "instruktur"]]],
  ] : [];
  return (
    <>
      <PageHead title={`Halo, ${actor.name.split(" ")[0]}`} intro={d.todo.length ? "Berikut pekerjaan yang menunggu Anda." : "Tidak ada pekerjaan yang menunggu Anda saat ini."} />
      {d.todo.length > 0 && <ul className="mb-8 divide-y divide-line border-y border-line">{d.todo.map((t) => <li key={t.text}><Link href={t.href} className="group flex min-h-14 items-center gap-4 py-2"><span className="w-14 text-right font-serif text-3xl tabular-nums text-ember">{t.n}</span><span className="flex-1 font-medium group-hover:underline">{t.text}</span><span aria-hidden className="pr-2 text-royal">→</span></Link></li>)}</ul>}
      <Panel title="Kelas berjalan dan terdekat" flush><Table rows={d.next} empty="Belum ada kelas yang dijadwalkan." columns={[{ head: "Kelas", cell: (r) => <Link className="font-semibold text-royal hover:underline" href={`/app/kelas/${r.id}`}>{r.title}<span className="block text-sm font-normal text-muted">{r.no}</span></Link> }, { head: "Jadwal", cell: (r) => fmtRange(r.a, r.b) }, { head: "Peserta", num: true, cell: (r) => `${r.seats} dari ${r.capacity}` }, { head: "Status", cell: (r) => <Badge value={r.status} /> }]} /></Panel>
      {d.k && <Panel title="Kinerja" note={`Kelas yang dimulai ${fmtRange(period.from, period.to)}`} action={<Link className="btn btn-line btn-sm" href={`/app/laporan?${qs}`}>Lihat laporan</Link>}>
        <form className="mb-6 flex flex-wrap items-end gap-3"><div><label className="label" htmlFor="dari">Dari</label><input id="dari" name="dari" type="date" className="input" defaultValue={period.from} /></div><div><label className="label" htmlFor="sampai">Sampai</label><input id="sampai" name="sampai" type="date" className="input" defaultValue={period.to} /></div>
          <Select name="kategori" label="Kategori" value={query.kategori} options={d.k.categories} blank="Semua" /><div className="max-w-60"><Select name="program" label="Program" value={query.program} options={d.k.programs} blank="Semua" /></div>{d.k.clients.length > 0 && <div className="max-w-60"><Select name="perusahaan" label="Perusahaan" value={query.perusahaan} options={d.k.clients} blank="Semua" /></div>}{d.k.instructors.length > 0 && <div className="max-w-60"><Select name="instruktur" label="Instruktur" value={query.instruktur} options={d.k.instructors} blank="Semua" /></div>}<button className="btn btn-line">Terapkan</button></form>
        <div className="grid gap-x-12 gap-y-8 md:grid-cols-2">{ledger.map(([title, items]) => <section key={title}><h3 className="mb-1 text-lg">{title}</h3><dl>{items.map(([l, v, report]) => <div key={l} className="flex items-baseline justify-between gap-4 border-b border-line py-2.5"><dt className="text-muted">{report ? <Link href={`/app/laporan?laporan=${report}&${qs}`} className="hover:text-royal hover:underline">{l}</Link> : l}</dt><dd className="text-right font-serif text-xl tabular-nums">{v}</dd></div>)}</dl></section>)}</div>
        <p className="hint mt-5">Pendapatan hanya menghitung referensi yang lunas dan sudah direkonsiliasi dengan RTICORE. Terakhir dihitung {fmtDateTime(new Date())}.</p>
      </Panel>}
    </>
  );
}
