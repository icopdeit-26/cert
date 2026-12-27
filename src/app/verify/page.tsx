import type { Metadata } from "next";
import { QrCode, ShieldCheck } from "lucide-react";
import { ActionForm, Submit } from "@/components/forms";
import { PublicShell } from "@/components/public-shell";
import { Field } from "@/components/ui";
import { search } from "./actions";

export const metadata: Metadata = { title: "Verifikasi sertifikat", description: "Periksa keaslian dan status sertifikat RTI Institute." };
export default function VerifyPage() {
  const configured = Boolean(process.env.DATABASE_URL);
  return (
    <PublicShell>
      <div className="page-wrap public-subpage">
        <div className="public-subpage-head"><p className="section-kicker">Validasi dokumen</p><h1>Verifikasi sertifikat</h1><p>Pastikan sertifikat diterbitkan oleh RTI Institute dan periksa statusnya.</p></div>
        <div className="verify-page-grid">
          <div className="panel public-form-panel">
            <h2 className="text-xl">Cari berdasarkan data sertifikat</h2>
            <p className="mb-6 mt-2 text-sm text-muted">Masukkan nomor dan nama persis seperti yang tertulis pada dokumen.</p>
            {configured ? <ActionForm action={search} className="grid gap-5"><Field label="Nomor sertifikat" name="number" placeholder="RTI/TRN/2027/000001" autoComplete="off" required /><Field label="Nama pada sertifikat" name="holder" autoComplete="off" required hint="Termasuk gelar bila tercantum." /><Submit>Periksa sertifikat</Submit></ActionForm> : <p className="notice notice-warn" role="status">Layanan verifikasi belum tersedia. Silakan kembali setelah layanan diaktifkan.</p>}
          </div>
          <aside className="verification-guide" aria-label="Panduan pemeriksaan sertifikat">
            <div><span className="icon-disc"><QrCode size={25} aria-hidden="true" /></span><h2 className="mt-4 text-lg">Menggunakan QR Code</h2><p className="mt-2 text-sm text-muted">Pindai QR Code pada sertifikat asli untuk membuka halaman verifikasi langsung.</p></div>
            <div><span className="icon-disc"><ShieldCheck size={25} aria-hidden="true" /></span><h2 className="mt-4 text-lg">Privasi peserta</h2><p className="mt-2 text-sm text-muted">Nama diminta agar data peserta tidak dapat ditelusuri dengan sekadar menebak nomor urut sertifikat.</p></div>
          </aside>
        </div>
      </div>
    </PublicShell>
  );
}
