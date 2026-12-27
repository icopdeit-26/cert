import type { Metadata } from "next";
import { ArrowRight, CalendarDays } from "lucide-react";
import Link from "next/link";
import { PublicShell } from "@/components/public-shell";
import { fmtNumber, fmtRange, label } from "@/lib/labels";
import { openClasses } from "@/lib/public-classes";

export const metadata: Metadata = { title: "Jadwal pelatihan", description: "Kelas RTI Institute yang sedang membuka pendaftaran." };
export default async function PublicClasses() {
  const configured = Boolean(process.env.DATABASE_URL);
  const classes = configured ? await openClasses() : [];
  return (
    <PublicShell>
      <div className="page-wrap public-subpage">
        <div className="public-subpage-head"><p className="section-kicker">Pengembangan kompetensi</p><h1>Jadwal pelatihan</h1><p>Pilih kelas yang sedang membuka pendaftaran. Untuk pelatihan khusus perusahaan, kunjungi <a className="font-semibold text-royal underline" href="https://rtiinstitute.id">RTI Institute</a>.</p></div>
        {classes.length ? <ul className="course-list">{classes.map((c) => <li key={c.id}><Link href={`/pelatihan/${c.id}`} className="course-row group"><span className="course-date"><CalendarDays aria-hidden="true" size={19} />{fmtRange(c.startsOn, c.endsOn)}</span><span className="min-w-0"><span className="course-title">{c.title}</span><span className="mt-1 line-clamp-2 block text-sm text-muted">{c.description}</span><span className="course-meta">{label(c.method)} · {fmtNumber(c.hours, 1)} jam</span></span><ArrowRight className="course-arrow" size={21} aria-hidden="true" /></Link></li>)}</ul> : <div className="empty-course"><span className="icon-disc"><CalendarDays size={25} aria-hidden="true" /></span><div className="min-w-0"><h2 className="text-xl">{configured ? "Belum ada kelas yang menerima pendaftaran" : "Jadwal belum dapat ditampilkan"}</h2><p className="mt-1 text-sm text-muted">Anda dapat menjelajahi katalog program di situs RTI Institute.</p></div><a className="btn btn-line" href="https://rtiinstitute.id/program">Lihat katalog <ArrowRight size={18} aria-hidden="true" /></a></div>}
      </div>
    </PublicShell>
  );
}
