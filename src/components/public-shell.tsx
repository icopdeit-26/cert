import Link from "next/link";
import { Brand } from "./ui";

export function PublicShell({ children, en }: { children: React.ReactNode; en?: boolean }) {
  return (
    <div className="public-shell flex min-h-dvh flex-col">
      <a href="#isi" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:bg-white focus:p-3">{en ? "Skip to content" : "Langsung ke isi"}</a>
      <header className="public-header" lang={en ? "en" : "id"}>
        <div className="public-header-inner">
          <Link href="/" aria-label="RTI CERT · RTI Institute"><Brand /></Link>
          <nav aria-label={en ? "Main" : "Utama"} className="public-nav">
            <Link href="/pelatihan" className="public-nav-link">{en ? "Classes" : "Pelatihan"}</Link>
            <Link href="/verify" className="public-nav-link">{en ? "Verify" : "Verifikasi"}</Link>
            <Link className="btn btn-primary" href="/masuk">{en ? "Sign in" : "Masuk"}</Link>
          </nav>
        </div>
      </header>
      <main id="isi" className="min-w-0 flex-1">{children}</main>
      <footer className="public-footer" lang={en ? "en" : "id"}>
        <div className="public-footer-inner">
          <div><Link href="/"><Brand light /></Link><p className="mt-3 max-w-sm text-sm text-white/80">PT Riset Teknologi Indonesia · RTI Institute</p></div>
          <nav aria-label={en ? "Footer" : "Tautan kaki halaman"} className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
            <a className="footer-link" href="https://rtiinstitute.id">{en ? "RTI Institute website" : "Situs RTI Institute"}</a>
            <Link className="footer-link" href="/privasi">{en ? "Privacy" : "Privasi"}</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
