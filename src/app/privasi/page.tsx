import type { Metadata } from "next";
import { PublicShell } from "@/components/public-shell";
import { asSystem } from "@/db/client";
import { getSetting, POLICY_VERSION } from "@/lib/settings";

export const metadata: Metadata = { title: "Pemberitahuan privasi" };
const SECTIONS: [string, string][] = [
  ["Data yang kami proses", "Nama, email, telepon, institusi, jabatan, pendaftaran, kehadiran, hasil penilaian, evaluasi, dan sertifikat. Kami tidak meminta nomor identitas kependudukan."],
  ["Tujuan", "Mengelola pendaftaran dan pelatihan, menilai kelayakan sertifikat, menerbitkan dan memverifikasi sertifikat, serta memenuhi permintaan Anda. Informasi program lain hanya dikirim bila Anda menyetujuinya secara terpisah."],
  ["Yang terlihat oleh publik", "Halaman verifikasi hanya menampilkan nama, program, nomor, tanggal, penerbit, dan status sertifikat. Email, telepon, nilai, dan data lain tidak ditampilkan."],
  ["Akses perusahaan", "Bila perusahaan mendaftarkan Anda, administratornya dapat melihat status dan kehadiran Anda. Nilai dan sertifikat hanya terbuka bila ada dasar pemrosesan data yang dicatat."],
  ["Penyimpanan", "Catatan sertifikat disimpan selama diperlukan untuk membuktikan keasliannya. Data lain ditinjau secara berkala sesuai kebijakan retensi RTI Institute."],
  ["Hak Anda", "Anda dapat meminta akses, perbaikan, penghapusan, atau menarik persetujuan melalui menu Layanan di portal peserta. Catatan sertifikat yang masih berlaku dapat dikecualikan dari penghapusan bila ada dasar hukumnya."],
];
export default async function PrivacyPage() {
  const contact = await asSystem((db) => getSetting(db, "privacy.contact"));
  return <PublicShell><article className="mx-auto max-w-3xl px-5 py-10"><h1 className="text-4xl sm:text-5xl">Pemberitahuan privasi</h1><p className="mt-3 text-muted">Versi {POLICY_VERSION}. Disusun dengan merujuk UU Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi.</p>{SECTIONS.map(([h, t]) => <section key={h} className="mt-8"><h2 className="text-2xl">{h}</h2><p className="mt-2 text-lg">{t}</p></section>)}<section className="mt-8"><h2 className="text-2xl">Kontak</h2><p className="mt-2 text-lg">{contact}</p></section></article></PublicShell>;
}
