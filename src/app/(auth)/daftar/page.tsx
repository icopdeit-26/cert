import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, PasswordField, Submit } from "@/components/forms";
import { Field } from "@/components/ui";
import { signUp } from "../actions";

export const metadata: Metadata = { title: "Buat akun peserta" };
export default function SignUpPage() {
  return (
    <>
      <h1 className="text-4xl">Buat akun peserta</h1>
      <p className="mt-2 mb-7 text-muted">Akun dipakai untuk mendaftar pelatihan, mengikuti ujian, dan mengunduh sertifikat.</p>
      <ActionForm action={signUp} className="grid gap-4">
        <Field label="Nama lengkap" name="name" autoComplete="name" required hint="Tulis persis seperti yang akan dicetak di sertifikat, termasuk gelar bila diperlukan." />
        <Field label="Email" name="email" type="email" autoComplete="email" required />
        <Field label="Nomor telepon" name="phone" type="tel" autoComplete="tel" required />
        <Field label="Institusi" name="institution" autoComplete="organization" />
        <PasswordField label="Kata sandi" name="password" autoComplete="new-password" hint="Minimal 12 karakter." />
        <label className="flex gap-3 text-sm"><input type="checkbox" name="consent" required className="mt-0.5" /><span>Saya setuju data saya diproses RTI Institute untuk administrasi pelatihan dan sertifikasi sesuai <Link href="/privasi" className="font-semibold text-royal underline">pemberitahuan privasi</Link>.</span></label>
        <Submit className="btn btn-primary w-full">Buat akun</Submit>
      </ActionForm>
      <Link href="/masuk" className="mt-6 text-sm font-semibold text-royal hover:underline">Sudah punya akun? Masuk</Link>
    </>
  );
}
