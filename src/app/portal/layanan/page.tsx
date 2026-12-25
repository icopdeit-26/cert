import { desc } from "drizzle-orm";
import type { Metadata } from "next";
import { ActionForm, Submit } from "@/components/forms";
import { Badge, Field, PageHead, Panel, Select, Table } from "@/components/ui";
import { certificates, privacyRequests, serviceTickets } from "@/db/schema";
import { asActor, requireActor } from "@/lib/auth";
import { fmtDate, fmtDateTime, label } from "@/lib/labels";
import { createTicket, rateTicket, requestPrivacy } from "../actions";

export const metadata: Metadata = { title: "Layanan" };
export default async function ServicePage({ searchParams }: { searchParams: Promise<{ sertifikat?: string }> }) {
  const actor = await requireActor("participant"), { sertifikat } = await searchParams;
  const d = await asActor(actor, async (db) => ({ tickets: await db.select().from(serviceTickets).orderBy(desc(serviceTickets.createdAt)), certs: await db.select({ id: certificates.id, no: certificates.certificateNo }).from(certificates), privacy: await db.select().from(privacyRequests).orderBy(desc(privacyRequests.createdAt)) }));
  return (
    <>
      <PageHead title="Layanan" intro="Ajukan koreksi, penerbitan ulang, keluhan, atau pertanyaan." />
      <Panel title="Buat permintaan"><ActionForm action={createTicket} clear className="grid gap-5"><div className="grid gap-5 md:grid-cols-2"><Select name="kind" label="Jenis" value={sertifikat ? "name_correction" : "information"} options={["information", "name_correction", "reissue", "complaint"].map((k) => [k, label(k)])} /><Select name="certificateId" label="Sertifikat terkait" value={sertifikat} blank="Tidak terkait sertifikat" options={d.certs.map((c) => [c.id, c.no])} /></div><Field label="Judul" name="subject" required minLength={5} maxLength={150} /><div><label className="label" htmlFor="description">Uraian</label><textarea id="description" name="description" className="input" required minLength={15} maxLength={4000} /><p className="hint">Untuk koreksi nama, tulis ejaan yang benar dan dokumen yang mendukungnya.</p></div><div><Submit>Kirim permintaan</Submit></div></ActionForm></Panel>
      <Panel title="Permintaan saya" flush><Table rows={d.tickets} empty="Belum ada permintaan." columns={[{ head: "Permintaan", cell: (r) => <><span className="font-semibold">{r.subject}</span><span className="block text-sm text-muted">{r.ticketNo}, {fmtDateTime(r.createdAt)}</span></> }, { head: "Status", cell: (r) => (r.status === "open" ? <span className="badge text-warn">Diterima</span> : <Badge value={r.status} />) }, { head: "Penyelesaian", cell: (r) => r.resolution ?? "–" }, { head: "Penilaian", cell: (r) => (r.satisfaction ? `${r.satisfaction} dari 5` : r.resolvedAt ? <ActionForm action={rateTicket.bind(null, r.id)} className="flex items-center gap-2" label={`Nilai ${r.ticketNo}`}><select name="satisfaction" aria-label="Kepuasan" className="input w-20">{[5, 4, 3, 2, 1].map((n) => <option key={n}>{n}</option>)}</select><Submit className="btn btn-line btn-sm">Nilai</Submit></ActionForm> : "–") }]} /></Panel>
      <Panel title="Hak atas data pribadi" note="Sesuai UU Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi"><ActionForm action={requestPrivacy} clear className="grid gap-5"><Select name="privacyKind" label="Permintaan" options={["access", "correction", "deletion", "withdrawal"].map((k) => [k, label(k)])} /><div><label className="label" htmlFor="privacyText">Keterangan</label><textarea id="privacyText" name="privacyText" className="input" maxLength={2000} /></div><div><Submit className="btn btn-line">Kirim permintaan data</Submit></div></ActionForm>{d.privacy.length > 0 && <ul className="mt-6 divide-y divide-line border-t border-line">{d.privacy.map((p) => <li key={p.id} className="flex flex-wrap justify-between gap-3 py-3"><span>{label(p.kind)}, tenggat tanggapan {fmtDate(p.dueOn)}</span><Badge value={p.status} /></li>)}</ul>}</Panel>
    </>
  );
}
