import { asc, count, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmAction } from "@/components/forms";
import { Badge, Facts, PageHead, Panel, Table } from "@/components/ui";
import { certificateDocuments, certificateEvents, certificateRenewals, certificates, certificateVerifications, notifications, users } from "@/db/schema";
import { asActor, can, requirePerm } from "@/lib/auth";
import { fmtDate, fmtDateTime, fmtNumber, fmtRange, label } from "@/lib/labels";
import { control, followUp } from "../../sertifikasi/actions";

export const metadata: Metadata = { title: "Rincian sertifikat" };
const EVENTS: Record<string, string> = { issued: "Diterbitkan", reissued: "Diterbitkan ulang", renewed: "Diperpanjang", imported: "Diimpor dari data historis", suspended: "Ditangguhkan", restored: "Dipulihkan", revoked: "Dicabut", superseded: "Digantikan", expired: "Kedaluwarsa" };
export default async function CertificateDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const actor = await requirePerm("certificates.read");
  const data = await asActor(actor, async (db) => {
    const [c] = await db.select().from(certificates).where(eq(certificates.id, id));
    if (!c) return null;
    const [doc] = await db.select({ size: certificateDocuments.size }).from(certificateDocuments).where(eq(certificateDocuments.certificateId, id));
    const events = await db.select({ id: certificateEvents.id, e: certificateEvents, actor: users.name }).from(certificateEvents).leftJoin(users, eq(users.id, certificateEvents.actorId)).where(eq(certificateEvents.certificateId, id)).orderBy(asc(certificateEvents.createdAt));
    const [checks] = await db.select({ n: count() }).from(certificateVerifications).where(eq(certificateVerifications.certificateId, id));
    const [mail] = await db.select({ status: notifications.status, sentAt: notifications.sentAt }).from(notifications).where(eq(notifications.idempotencyKey, `certificate:${id}`));
    const [renewal] = await db.select().from(certificateRenewals).where(eq(certificateRenewals.certificateId, id));
    return { c, doc, events, checks: checks!.n, mail, renewal };
  });
  if (!data) notFound();
  const { c } = data, live = ["active", "expired"].includes(c.status), ctl = can(actor, "certificates.control"), sub = can(actor, "certification.submit") && live;
  return (
    <>
      <PageHead title={c.certificateNo} back={{ href: "/app/sertifikat", label: "Sertifikat terbit" }} intro={<span className="flex flex-wrap items-center gap-4"><span>{c.recipientName}</span><Badge value={c.status} /></span>}>
        {data.doc && <a className="btn btn-primary" href={`/api/sertifikat/${id}/pdf`}>Unduh PDF</a>}<Link className="btn btn-line" href={`/verify/${c.verificationToken}`}>Halaman verifikasi</Link>
      </PageHead>
      {data.renewal?.status === "requested" && <p className="notice notice-warn mb-6">Peserta meminta perpanjangan: {data.renewal.statement}</p>}
      <Panel title="Data sertifikat"><Facts items={[["Program", c.programTitle], ["Jenis", label(c.certificateType)], ["Pelaksanaan", c.heldFrom ? fmtRange(c.heldFrom, c.heldUntil) : null], ["Durasi", c.hours ? `${fmtNumber(c.hours, 1)} jam` : null], ["Penerbit", c.issuerName], ["Tanggal terbit", fmtDate(c.issuedAt)], ["Berlaku sampai", c.validUntil ? fmtDate(c.validUntil) : "Tanpa batas waktu"], ["SHA-256 dokumen", c.documentSha256 ?? "Dokumen asli belum disimpan"], ["Pemeriksaan publik", `${data.checks} kali`], ["Email ke peserta", data.mail ? `${label(data.mail.status)}${data.mail.sentAt ? `, ${fmtDateTime(data.mail.sentAt)}` : ""}` : "Tidak dikirim"]]} /></Panel>
      {sub || (ctl && (live || c.status === "suspended")) ? <Panel title="Tindakan"><div className="flex flex-wrap gap-2">
        {sub && <><ConfirmAction action={followUp.bind(null, "reissue", id)} fields={{}} trigger="Ajukan penerbitan ulang" className="btn btn-line" title="Ajukan penerbitan ulang?" text="Sertifikat baru memakai nama terkini pada data peserta. Sertifikat ini ditandai digantikan setelah yang baru terbit." reason="Alasan" confirm="Ajukan" />{c.validUntil && <ConfirmAction action={followUp.bind(null, "renewal", id)} fields={{}} trigger="Ajukan perpanjangan" className="btn btn-line" title="Ajukan perpanjangan?" text="Sistem memeriksa poin CPD dan ketentuan skema sebelum pengajuan dibuat." reason="Dasar perpanjangan" confirm="Ajukan" />}</>}
        {ctl && c.status === "active" && <ConfirmAction action={control.bind(null, "suspend", id)} fields={{}} trigger="Tangguhkan" className="btn btn-line" title="Tangguhkan sertifikat ini?" text="Halaman verifikasi publik langsung menampilkan status ditangguhkan. Peserta mendapat pemberitahuan." reason="Alasan" confirm="Tangguhkan" />}
        {ctl && c.status === "suspended" && <ConfirmAction action={control.bind(null, "restore", id)} fields={{}} trigger="Pulihkan" className="btn btn-line" title="Pulihkan sertifikat ini?" text="Sertifikat kembali berlaku pada halaman verifikasi." reason="Alasan" confirm="Pulihkan" />}
        {ctl && <ConfirmAction action={control.bind(null, "revoke", id)} fields={{}} trigger="Cabut sertifikat" className="btn btn-bad" title="Cabut sertifikat ini?" text="Pencabutan tidak dapat dibatalkan dan langsung terlihat pada halaman verifikasi." reason="Alasan pencabutan" confirm="Cabut permanen" />}
      </div></Panel> : null}
      <Panel title="Riwayat" flush><Table rows={data.events} empty="Belum ada riwayat." columns={[{ head: "Waktu", cell: (r) => fmtDateTime(r.e.createdAt) }, { head: "Peristiwa", cell: (r) => <span className="font-semibold">{EVENTS[r.e.event] ?? r.e.event}</span> }, { head: "Oleh", cell: (r) => r.actor ?? "Sistem" }, { head: "Keterangan", cell: (r) => r.e.reason ?? "–" }]} /></Panel>
    </>
  );
}
