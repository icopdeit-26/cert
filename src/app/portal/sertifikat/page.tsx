import { desc } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { ConfirmAction } from "@/components/forms";
import { Badge, Empty, PageHead, Panel } from "@/components/ui";
import { certificateRenewals, certificates } from "@/db/schema";
import { asActor, requireActor } from "@/lib/auth";
import { addDays, fmtDate, label, today } from "@/lib/labels";
import { requestRenewal } from "../actions";

export const metadata: Metadata = { title: "Sertifikat saya" };
export default async function MyCertificates() {
  const actor = await requireActor("participant");
  const { certs, renewals } = await asActor(actor, async (db) => ({ certs: await db.select().from(certificates).orderBy(desc(certificates.issuedAt)), renewals: await db.select().from(certificateRenewals) }));
  return (
    <>
      <PageHead title="Sertifikat saya" intro="Bagikan tautan verifikasi agar pihak lain dapat memeriksa keaslian sertifikat tanpa meminta berkas." />
      {certs.length === 0 && <Panel><Empty>Belum ada sertifikat. Sertifikat tampil setelah kelas ditutup, syaratnya terpenuhi, dan penerbitannya disetujui.</Empty></Panel>}
      <ul className="grid gap-5">{certs.map((c) => { const r = renewals.find((x) => x.certificateId === c.id && ["requested", "submitted"].includes(x.status)), due = c.validUntil && ["active", "expired"].includes(c.status) && c.validUntil <= addDays(today(), 90); return (
        <li key={c.id} className="panel p-6"><div className="flex flex-wrap items-start justify-between gap-4"><div className="min-w-0"><p className="text-sm text-muted">Sertifikat {label(c.certificateType).toLowerCase()}</p><h2 className="mt-0.5 text-2xl">{c.programTitle}</h2><p className="mt-1 text-muted">{c.certificateNo}</p></div><Badge value={c.status} /></div>
          <p className="mt-3">Terbit {fmtDate(c.issuedAt)}. {c.validUntil ? `Berlaku sampai ${fmtDate(c.validUntil)}.` : "Berlaku tanpa batas waktu."}</p>
          <div className="mt-5 flex flex-wrap gap-2">{c.documentSha256 && <a className="btn btn-primary btn-sm" href={`/api/sertifikat/${c.id}/pdf`}>Unduh PDF</a>}<Link className="btn btn-line btn-sm" href={`/verify/${c.verificationToken}`}>Buka tautan verifikasi</Link><Link className="btn btn-line btn-sm" href={`/portal/layanan?sertifikat=${c.id}`}>Ajukan koreksi</Link>{r ? <span className="badge self-center text-warn">Perpanjangan {label(r.status).toLowerCase()}</span> : due ? <ConfirmAction action={requestRenewal.bind(null, c.id)} fields={{}} trigger="Ajukan perpanjangan" className="btn btn-accent btn-sm" title="Ajukan perpanjangan?" text="Petugas memeriksa poin CPD dan ketentuan skema sebelum sertifikat baru terbit." reason="Kegiatan profesional sejak sertifikat terbit" confirm="Kirim permintaan" /> : null}</div></li>); })}</ul>
    </>
  );
}
