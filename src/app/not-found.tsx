import Link from "next/link";
import { Brand } from "@/components/ui";
export default function NotFound() { return <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-5"><Brand /><h1 className="mt-8 text-4xl">Halaman tidak ditemukan</h1><p className="mt-3 text-muted">Alamatnya mungkin keliru, atau akun Anda tidak memiliki akses ke halaman ini.</p><Link href="/" className="btn btn-primary mt-6 w-fit">Ke halaman utama</Link></main>; }
