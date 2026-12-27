import { ArrowRight, CalendarDays, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { ActionForm, Submit } from "@/components/forms";
import { PublicShell } from "@/components/public-shell";
import { Field } from "@/components/ui";
import { fmtNumber, fmtRange, label } from "@/lib/labels";
import { openClasses } from "@/lib/public-classes";
import { search } from "./verify/actions";

export default async function HomePage() {
  // Saat koneksi belum dipasang, jangan menyamakan ketidaktersediaan layanan
  // dengan absennya kelas. Operasi data dan pemeriksaan keamanan tetap di server.
  const configured = Boolean(process.env.DATABASE_URL);
  const classes = configured ? (await openClasses()).slice(0, 4) : [];
  return (
    <PublicShell>
      <section className="home-hero">
        <div className="page-wrap home-hero-grid">
          <div className="home-intro">
            <p className="section-kicker">Pelatihan &amp; sertifikasi profesional</p>
            <h1>Sertifikat tepercaya.<span className="block">Perjalanan belajar yang tercatat.</span></h1>
            <p className="home-lead">Temukan pelatihan, kelola riwayat belajar, dan periksa keaslian sertifikat RTI Institute melalui satu portal.</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/pelatihan" className="btn btn-primary">Lihat jadwal pelatihan <ArrowRight aria-hidden="true" size={18} /></Link>
              <Link href="/masuk" className="btn btn-line">Masuk ke akun</Link>
            </div>
          </div>
          <div className="home-visual" aria-hidden="true">
            {/* Fotografi dekoratif; teks dan semua fungsi tetap dalam HTML. */}
            <img src="/brand/cert-people.webp" alt="" width="1080" height="720" fetchPriority="high" />
          </div>
        </div>
      </section>

      <section className="page-wrap verify-band" aria-labelledby="verify-heading">
        <div className="verify-card">
          <div className="verify-intro">
            <span className="icon-disc"><ShieldCheck size={26} aria-hidden="true" /></span>
            <div className="min-w-0"><h2 id="verify-heading">Periksa sertifikat</h2><p className="text-sm text-muted">Masukkan nomor dan nama sesuai dokumen Anda.</p></div>
          </div>
          {configured ? (
            <ActionForm action={search} label="Periksa sertifikat" className="verify-fields">
              <Field label="Nomor sertifikat" name="number" placeholder="RTI/TRN/2027/000001" autoComplete="off" required />
              <Field label="Nama pada sertifikat" name="holder" autoComplete="off" required />
              <Submit className="btn btn-primary w-full">Periksa keaslian <ArrowRight aria-hidden="true" size={18} /></Submit>
            </ActionForm>
          ) : (
            <div className="verify-unavailable">
              <p className="text-sm text-muted">Layanan verifikasi sedang disiapkan. Silakan kembali setelah layanan tersedia.</p>
              <Link href="/verify" className="btn btn-line">Panduan verifikasi <ArrowRight aria-hidden="true" size={18} /></Link>
            </div>
          )}
        </div>
      </section>

      <section className="page-wrap home-programs" aria-labelledby="program-title">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div><p className="section-kicker">Jadwal pelatihan</p><h2 id="program-title" className="section-title">Rencanakan langkah berikutnya</h2><p className="mt-2 max-w-xl text-muted">Temukan kelas RTI Institute yang sedang menerima pendaftaran.</p></div>
          <Link href="/pelatihan" className="link-with-icon">Lihat semua jadwal <ArrowRight aria-hidden="true" size={18} /></Link>
        </div>
        {classes.length ? <ul className="course-list">{classes.map((c) => <li key={c.id}><Link href={`/pelatihan/${c.id}`} className="course-row group"><span className="course-date"><CalendarDays aria-hidden="true" size={19} />{fmtRange(c.startsOn, c.endsOn)}</span><span className="min-w-0"><span className="course-title">{c.title}</span><span className="course-meta">{label(c.method)} · {fmtNumber(c.hours, 1)} jam</span></span><ArrowRight className="course-arrow" size={21} aria-hidden="true" /></Link></li>)}</ul> : (
          <div className="empty-course"><span className="icon-disc"><CalendarDays aria-hidden="true" size={25} /></span><div className="min-w-0"><h3>{configured ? "Belum ada pendaftaran yang dibuka" : "Jadwal belum dapat ditampilkan"}</h3><p className="mt-1 text-sm text-muted">Untuk melihat pilihan program RTI Institute, kunjungi katalog pelatihan kami.</p></div><a className="btn btn-line" href="https://rtiinstitute.id/program">Lihat katalog <ArrowRight aria-hidden="true" size={18} /></a></div>
        )}
      </section>
    </PublicShell>
  );
}
