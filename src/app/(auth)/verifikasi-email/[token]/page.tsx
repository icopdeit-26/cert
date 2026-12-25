import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, Submit } from "@/components/forms";
import { confirmEmail } from "../../actions";

export const metadata: Metadata = { title: "Verifikasi email" };
// Verifikasi memakai tombol karena pemindai email kantor sering membuka tautan secara otomatis.
export default async function VerifyEmailPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <>
      <h1 className="text-4xl">Verifikasi email</h1>
      <p className="mt-2 mb-7 text-muted">Tekan tombol di bawah untuk mengaktifkan akun Anda.</p>
      <ActionForm action={confirmEmail.bind(null, token)}><Submit className="btn btn-primary w-full">Aktifkan akun</Submit></ActionForm>
      <Link href="/masuk" className="mt-6 text-sm font-semibold text-royal hover:underline">Ke halaman masuk</Link>
    </>
  );
}
