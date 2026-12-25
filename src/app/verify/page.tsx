import type { Metadata } from "next";
import { ActionForm, Submit } from "@/components/forms";
import { PublicShell } from "@/components/public-shell";
import { Field } from "@/components/ui";
import { search } from "./actions";

export const metadata: Metadata = { title: "Verifikasi sertifikat", description: "Periksa keaslian dan status sertifikat RTI Institute." };
export default function VerifyPage() {
  return (
    <PublicShell><div className="mx-auto max-w-2xl px-5 py-10 sm:py-16"><h1 className="text-4xl sm:text-5xl">Verifikasi sertifikat</h1><p className="mb-8 mt-3 text-lg text-muted">Cara tercepat adalah memindai QR Code pada sertifikat. Bila tidak bisa, masukkan nomor dan nama persis seperti yang tertulis.</p>
      <div className="panel p-6 sm:p-8"><ActionForm action={search} className="grid gap-5"><Field label="Nomor sertifikat" name="number" placeholder="RTI/TRN/2027/000001" autoComplete="off" required /><Field label="Nama pada sertifikat" name="holder" autoComplete="off" required hint="Termasuk gelar bila tercantum." /><div><Submit>Periksa sertifikat</Submit></div></ActionForm></div>
      <p className="mt-6 text-sm text-muted">Nama diminta agar data peserta tidak dapat ditelusuri dengan menebak nomor urut.</p></div></PublicShell>
  );
}
