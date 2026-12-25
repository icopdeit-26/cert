import type { Metadata } from "next";
import Link from "next/link";
import { PublicShell } from "@/components/public-shell";
import { fmtNumber, fmtRange, label } from "@/lib/labels";
import { openClasses } from "@/lib/public-classes";

export const metadata: Metadata = { title: "Jadwal pelatihan", description: "Kelas RTI Institute yang sedang membuka pendaftaran." };
export default async function PublicClasses() {
  const classes = await openClasses();
  return <PublicShell><div className="mx-auto max-w-5xl px-5 py-10 sm:px-10"><h1 className="text-4xl sm:text-5xl">Jadwal pelatihan</h1><p className="mb-8 mt-3 max-w-2xl text-lg text-muted">Kelas publik yang sedang membuka pendaftaran. Untuk pelatihan khusus perusahaan, hubungi kami melalui rtiinstitute.id.</p>
    {classes.length ? <ul className="divide-y divide-line border-y border-line">{classes.map((c) => <li key={c.id}><Link href={`/pelatihan/${c.id}`} className="group grid gap-1 py-6 sm:grid-cols-[13rem_1fr] sm:gap-6"><span className="text-muted">{fmtRange(c.startsOn, c.endsOn)}<span className="block">{label(c.method)}, {fmtNumber(c.hours, 1)} jam</span></span><span><span className="font-serif text-2xl group-hover:underline">{c.title}</span><span className="mt-1 line-clamp-2 block text-muted">{c.description}</span></span></Link></li>)}</ul> : <p className="text-muted">Belum ada kelas publik yang membuka pendaftaran saat ini.</p>}</div></PublicShell>;
}
