import type { Metadata } from "next";
import Link from "next/link";
import { HashCheck } from "@/components/hash-check";
import { PublicShell } from "@/components/public-shell";
import { clientIpHash, hit } from "@/lib/rate-limit";
import { fmtDate } from "@/lib/labels";
import { lookup } from "@/lib/verify";

export const metadata: Metadata = { title: "Hasil verifikasi", robots: { index: false, follow: false } };
const T = {
  id: { active: ["Sertifikat asli dan berlaku", "Data di bawah ini cocok dengan catatan penerbitan RTI Institute."], expired: ["Sertifikat asli, masa berlakunya sudah berakhir", "Sertifikat ini benar diterbitkan RTI Institute, tetapi tidak lagi berlaku."], suspended: ["Sertifikat sedang ditangguhkan", "Jangan dijadikan dasar keputusan sampai statusnya dipulihkan."], revoked: ["Sertifikat sudah dicabut", "RTI Institute mencabut sertifikat ini dan tidak lagi mengakuinya."], superseded: ["Sertifikat sudah digantikan", "Ada sertifikat lebih baru untuk program ini. Minta versi terbaru kepada pemegangnya."], none: ["Sertifikat tidak ditemukan", "Tautan ini tidak cocok dengan sertifikat mana pun yang diterbitkan RTI Institute."], many: ["Terlalu banyak pemeriksaan", "Tunggu beberapa menit, lalu muat ulang halaman ini."],
    name: "Nama", program: "Program", type: "Jenis", no: "Nomor sertifikat", issued: "Tanggal terbit", issuer: "Penerbit", valid: "Berlaku sampai", forever: "Tanpa batas waktu", old: "Data ini berasal dari sertifikat lama yang dipindahkan ke RTI CERT setelah disetujui pejabat berwenang.", again: "Periksa sertifikat lain", types: { attendance: "Kehadiran", completion: "Penyelesaian pelatihan", passing: "Kelulusan", competency: "Kompetensi profesional" }, checked: "Diperiksa pada" },
  en: { active: ["Certificate is genuine and valid", "The details below match RTI Institute's issuance records."], expired: ["Certificate is genuine but has expired", "RTI Institute issued this certificate, but it is no longer valid."], suspended: ["Certificate is suspended", "Do not rely on it until its status is restored."], revoked: ["Certificate has been revoked", "RTI Institute has withdrawn this certificate and no longer recognises it."], superseded: ["Certificate has been replaced", "A newer certificate exists. Ask the holder for the latest version."], none: ["Certificate not found", "This link does not match any certificate issued by RTI Institute."], many: ["Too many checks", "Wait a few minutes, then reload this page."],
    name: "Name", program: "Programme", type: "Type", no: "Certificate number", issued: "Issued on", issuer: "Issuer", valid: "Valid until", forever: "No expiry", old: "This record was transferred from an earlier certificate after approval by an authorised officer.", again: "Check another certificate", types: { attendance: "Attendance", completion: "Training completion", passing: "Assessment pass", competency: "Professional competency" }, checked: "Checked on" },
} as const;
export default async function ResultPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ lang?: string }> }) {
  const { token } = await params, en = (await searchParams).lang === "en", t = en ? T.en : T.id, loc = en ? "en-GB" : "id-ID";
  const ip = await clientIpHash(), allowed = await hit(`verify:${ip}`, 60, 600), c = allowed ? await lookup(token, "web", ip) : null;
  const status = (!allowed ? "many" : c ? c.status : "none") as "active", [title, text] = t[status], good = c?.status === "active";
  return (
    <PublicShell en={en}><div className="mx-auto max-w-3xl px-5 pb-10" lang={en ? "en" : "id"}>
      <div className="mb-4 flex justify-end text-sm font-semibold"><Link className="px-2 py-2 text-royal hover:underline" href={en ? `/verify/${token}` : `/verify/${token}?lang=en`}>{en ? "Bahasa Indonesia" : "English"}</Link></div>
      <section className={`rounded-[0.6rem_3.5rem_0.6rem_3.5rem] p-7 text-white sm:p-10 ${good ? "bg-ok" : c?.status === "expired" || c?.status === "superseded" ? "bg-warn" : "bg-bad"}`}><h1 className="text-3xl sm:text-4xl">{title}</h1><p className="mt-2 max-w-xl text-white/90">{text}</p></section>
      {c && <><dl className="mt-8 grid gap-x-10 sm:grid-cols-2">{([[t.name, c.recipientName], [t.program, c.programTitle], [t.type, t.types[c.certificateType as "completion"] ?? c.certificateType], [t.no, c.certificateNo], [t.issued, fmtDate(c.issuedAt, loc)], [t.valid, c.validUntil ? fmtDate(c.validUntil, loc) : t.forever], [t.issuer, c.issuerName], [t.checked, fmtDate(new Date(), loc)]] as const).map(([k, v]) => <div key={k} className="border-b border-line py-3.5"><dt className="text-sm text-muted">{k}</dt><dd className="font-serif text-xl [overflow-wrap:anywhere]">{v}</dd></div>)}</dl>
        {c.historical && <p className="notice mt-6">{t.old}</p>}{c.documentSha256 && <div className="mt-8"><HashCheck expected={c.documentSha256} en={en} /></div>}</>}
      <p className="mt-8"><Link href="/verify" className="font-semibold text-royal hover:underline">{t.again}</Link></p>
    </div></PublicShell>
  );
}
