import type { Metadata } from "next";
import Link from "next/link";
import { checkIn } from "@/app/portal/actions";
import { ActionForm, Submit } from "@/components/forms";
import { Brand } from "@/components/ui";
import { getActor } from "@/lib/auth";

export const metadata: Metadata = { title: "Absensi" };
export default async function CheckInPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params, actor = await getActor();
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-10"><Brand /><h1 className="mt-8 text-4xl">Absensi sesi</h1>
      {actor?.scope === "participant" ? <><p className="mb-6 mt-2 text-muted">Anda masuk sebagai {actor.name}.</p><ActionForm action={checkIn.bind(null, token) as never}><Submit className="btn btn-primary w-full">Catat kehadiran saya</Submit></ActionForm></> : <><p className="mb-6 mt-2 text-muted">Masuk dengan akun peserta, lalu pindai QR kembali.</p><Link className="btn btn-primary" href="/masuk">Masuk</Link></>}
    </main>
  );
}
