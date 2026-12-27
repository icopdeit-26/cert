import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Brand } from "@/components/ui";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="auth-layout">
      <aside className="auth-aside">
        <Link href="/" className="w-fit"><Brand light /></Link>
        <div className="auth-photo" aria-hidden="true">
          <img src="/brand/cert-people.webp" alt="" width="1080" height="720" />
        </div>
        <div className="auth-message">
          <p className="text-[clamp(1.65rem,2.5vw,2.65rem)] font-semibold leading-tight">Satu portal untuk perjalanan belajar Anda.</p>
          <p className="mt-3 max-w-md text-white/85">Akses kelas, riwayat belajar dan sertifikat yang diterbitkan RTI Institute.</p>
          <Link href="/verify" className="mt-6 inline-flex items-center gap-2 font-semibold text-white underline underline-offset-4">Periksa keaslian sertifikat <ArrowRight size={19} aria-hidden="true" /></Link>
        </div>
      </aside>
      <main className="auth-main">
        <div className="mb-9 lg:hidden"><Link href="/"><Brand /></Link></div>
        <div className="auth-content">{children}</div>
      </main>
    </div>
  );
}
