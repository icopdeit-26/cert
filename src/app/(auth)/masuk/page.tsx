import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm, PasswordField, Submit } from "@/components/forms";
import { Field } from "@/components/ui";
import { getActor, homeFor } from "@/lib/auth";
import { signIn } from "../actions";

export const metadata: Metadata = { title: "Masuk" };
export default async function SignInPage() {
  const actor = await getActor();
  if (actor) redirect(homeFor(actor.scope));
  return (
    <>
      <h1 className="text-4xl">Masuk</h1>
      <p className="mt-2 mb-7 text-muted">Selamat datang kembali. Masuk untuk mengakses pelatihan, sertifikat, dan layanan RTI Institute.</p>
      <ActionForm action={signIn} className="grid gap-5">
        <Field label="Email" name="email" type="email" autoComplete="username" required />
        <PasswordField label="Kata sandi" name="password" autoComplete="current-password" />
        <Submit className="btn btn-primary w-full">Masuk</Submit>
      </ActionForm>
      <p className="mt-6 flex flex-wrap justify-between gap-3 text-sm font-semibold text-royal"><Link href="/lupa-sandi" className="py-2 hover:underline">Lupa kata sandi</Link><Link href="/daftar" className="py-2 hover:underline">Buat akun peserta</Link></p>
    </>
  );
}
