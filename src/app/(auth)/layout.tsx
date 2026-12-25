import Link from "next/link";
import { Brand } from "@/components/ui";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,34rem)]">
      <div className="hero-arc hidden flex-col justify-between p-12 lg:flex lg:rounded-none lg:rounded-br-[9rem]">
        <Link href="/"><Brand light /></Link>
        <div className="max-w-lg pb-6"><p className="font-serif text-4xl leading-tight">Setiap sertifikat punya riwayat yang dapat diperiksa.</p>
          <p className="mt-4 text-white/80">Dari pendaftaran, kehadiran, dan penilaian, sampai persetujuan pejabat berwenang.</p></div>
        <Link href="/verify" className="w-fit font-semibold underline">Periksa keaslian sertifikat</Link>
      </div>
      <main className="flex flex-col justify-center px-5 py-10 sm:px-12"><div className="mb-8 lg:hidden"><Link href="/"><Brand /></Link></div>{children}</main>
    </div>
  );
}
