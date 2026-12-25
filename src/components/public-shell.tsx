import Link from "next/link";
import { Brand } from "./ui";

export function PublicShell({ children, en }: { children: React.ReactNode; en?: boolean }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-10"><Link href="/"><Brand /></Link><nav aria-label={en ? "Main" : "Utama"} className="flex items-center gap-1 text-sm font-semibold sm:gap-4"><Link className="px-2 py-2 hover:underline" href="/pelatihan">{en ? "Classes" : "Pelatihan"}</Link><Link className="px-2 py-2 hover:underline" href="/verify">{en ? "Verify" : "Verifikasi"}</Link><Link className="btn btn-primary btn-sm" href="/masuk">{en ? "Sign in" : "Masuk"}</Link></nav></header>
      <main className="flex-1">{children}</main>
      <footer className="mt-16 border-t border-line px-5 py-8 text-sm text-muted sm:px-10"><div className="flex flex-wrap justify-between gap-4"><p>PT Riset Teknologi Indonesia, RTI Institute</p><p className="flex gap-5"><a className="hover:underline" href="https://rtiinstitute.id">rtiinstitute.id</a><Link className="hover:underline" href="/privasi">{en ? "Privacy" : "Privasi"}</Link></p></div></footer>
    </div>
  );
}
