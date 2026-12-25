import Link from "next/link";
import { ActionForm, Submit } from "@/components/forms";
import { PublicShell } from "@/components/public-shell";
import { Field } from "@/components/ui";
import { fmtNumber, fmtRange, label } from "@/lib/labels";
import { openClasses } from "@/lib/public-classes";
import { search } from "./verify/actions";

export default async function HomePage() {
  const classes = (await openClasses()).slice(0, 4);
  return (
    <PublicShell>
      <section className="hero-arc px-5 pb-16 pt-14 sm:px-10 sm:pb-24 sm:pt-20"><div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[1.15fr_1fr]">
        <div><h1 className="text-[2.6rem] sm:text-6xl">Sertifikat yang dapat dibuktikan</h1><p className="mt-5 max-w-lg text-lg text-white/85">Periksa keaslian sertifikat RTI Institute, daftar pelatihan, dan simpan riwayat belajar Anda di satu tempat.</p><div className="mt-8 flex flex-wrap gap-3"><Link href="/pelatihan" className="btn btn-accent">Lihat jadwal pelatihan</Link><Link href="/masuk" className="btn border-white/50 text-white hover:border-white">Masuk ke akun</Link></div></div>
        <div className="rounded-[0.6rem_2.6rem_0.6rem_2.6rem] bg-white p-6 text-ink sm:p-8"><h2 className="mb-5 text-2xl">Periksa sertifikat</h2><ActionForm action={search} className="grid gap-4"><Field label="Nomor sertifikat" name="number" placeholder="RTI/TRN/2027/000001" autoComplete="off" required /><Field label="Nama pada sertifikat" name="holder" autoComplete="off" required /><Submit className="btn btn-primary w-full">Periksa keaslian</Submit></ActionForm></div>
      </div></section>
      <section className="mx-auto max-w-6xl px-5 pt-16 sm:px-10"><div className="flex flex-wrap items-end justify-between gap-4"><h2 className="text-3xl">Pelatihan yang membuka pendaftaran</h2><Link href="/pelatihan" className="font-semibold text-royal hover:underline">Lihat semua</Link></div>
        {classes.length ? <ul className="mt-5 divide-y divide-line border-y border-line">{classes.map((c) => <li key={c.id}><Link href={`/pelatihan/${c.id}`} className="group grid gap-1 py-5 sm:grid-cols-[13rem_1fr_auto] sm:items-baseline sm:gap-6"><span className="text-muted">{fmtRange(c.startsOn, c.endsOn)}</span><span className="font-serif text-xl group-hover:underline">{c.title}</span><span className="text-muted">{label(c.method)}, {fmtNumber(c.hours, 1)} jam</span></Link></li>)}</ul> : <p className="mt-5 text-muted">Belum ada kelas publik yang membuka pendaftaran. Lihat katalog program di <a className="font-semibold text-royal underline" href="https://rtiinstitute.id/program">rtiinstitute.id</a>.</p>}</section>
    </PublicShell>
  );
}
