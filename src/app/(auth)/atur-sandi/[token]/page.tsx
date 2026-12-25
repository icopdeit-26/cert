import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, PasswordField, Submit } from "@/components/forms";
import { choosePassword } from "../../actions";

export const metadata: Metadata = { title: "Buat kata sandi" };
export default async function SetPasswordPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <>
      <h1 className="text-4xl">Buat kata sandi</h1>
      <p className="mt-2 mb-7 text-muted">Minimal 12 karakter. Rangkaian beberapa kata lebih mudah diingat dan lebih kuat.</p>
      <ActionForm action={choosePassword.bind(null, token)} className="grid gap-5" clear>
        <PasswordField label="Kata sandi baru" name="password" autoComplete="new-password" /><PasswordField label="Ulangi kata sandi" name="confirm" autoComplete="new-password" />
        <Submit className="btn btn-primary w-full">Simpan kata sandi</Submit>
      </ActionForm>
      <Link href="/masuk" className="mt-6 text-sm font-semibold text-royal hover:underline">Ke halaman masuk</Link>
    </>
  );
}
