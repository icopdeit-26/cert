import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, Submit } from "@/components/forms";
import { Field } from "@/components/ui";
import { requestReset } from "../actions";

export const metadata: Metadata = { title: "Lupa kata sandi" };
export default function ForgotPage() {
  return (
    <>
      <h1 className="text-4xl">Atur ulang kata sandi</h1>
      <p className="mt-2 mb-7 text-muted">Kami akan mengirim tautan ke email yang terdaftar.</p>
      <ActionForm action={requestReset} className="grid gap-5"><Field label="Email" name="email" type="email" autoComplete="username" required /><Submit className="btn btn-primary w-full">Kirim tautan</Submit></ActionForm>
      <Link href="/masuk" className="mt-6 text-sm font-semibold text-royal hover:underline">Kembali ke halaman masuk</Link>
    </>
  );
}
