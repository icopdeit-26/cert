import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/forms";
import { Facts, PageHead, Panel, Select } from "@/components/ui";
import { certificates, corporateClients, participants, serviceTickets, users } from "@/db/schema";
import { asActor, can, requirePerm } from "@/lib/auth";
import { fmtDateTime, label } from "@/lib/labels";
import { updateTicket } from "../actions";

export const metadata: Metadata = { title: "Tiket" };
export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const actor = await requirePerm("tickets.read");
  const [r] = await asActor(actor, (db) => db.select({ t: serviceTickets, p: participants, c: corporateClients.name, no: certificates.certificateNo, owner: users.name }).from(serviceTickets).leftJoin(participants, eq(participants.id, serviceTickets.participantId)).leftJoin(corporateClients, eq(corporateClients.id, serviceTickets.clientId)).leftJoin(certificates, eq(certificates.id, serviceTickets.certificateId)).leftJoin(users, eq(users.id, serviceTickets.assignedTo)).where(eq(serviceTickets.id, id)));
  if (!r) notFound();
  return (
    <>
      <PageHead title={r.t.subject} back={{ href: "/app/tiket", label: "Tiket layanan" }} intro={r.t.ticketNo} />
      <Panel><p className="mb-6 max-w-3xl whitespace-pre-line text-lg">{r.t.description}</p><Facts items={[["Jenis", label(r.t.kind)], ["Dari", r.p ? <Link key="p" className="text-royal hover:underline" href={`/app/peserta/${r.p.id}`}>{r.p.fullName}</Link> : r.c], ["Sertifikat", r.no ? <Link key="c" className="text-royal hover:underline" href={`/app/sertifikat/${r.t.certificateId}`}>{r.no}</Link> : null], ["Dibuat", fmtDateTime(r.t.createdAt)], ["Tenggat", fmtDateTime(r.t.dueAt)], ["Penanggung jawab", r.owner], ["Selesai", fmtDateTime(r.t.resolvedAt)], ["Kepuasan", r.t.satisfaction ? `${r.t.satisfaction} dari 5` : null]]} />
        {["name_correction", "reissue"].includes(r.t.kind) && r.no && <p className="notice mt-6">Untuk koreksi nama: periksa bukti, perbaiki nama pada data peserta, lalu buka sertifikat dan pilih Ajukan penerbitan ulang.</p>}</Panel>
      {can(actor, "tickets.write") && <Panel title="Tindak lanjut"><ActionForm action={updateTicket.bind(null, id)} className="grid max-w-3xl gap-5"><div className="grid gap-5 sm:grid-cols-2"><Select name="status" label="Status" value={r.t.status} options={[["open", "Baru"], ["in_progress", "Diproses"], ["resolved", "Diselesaikan"], ["rejected", "Ditolak"]]} /><Select name="priority" label="Prioritas" value={r.t.priority} options={[["high", "Tinggi, 24 jam"], ["normal", "Normal, 72 jam"], ["low", "Rendah, 7 hari"]]} /></div><div><label className="label" htmlFor="resolution">Penyelesaian untuk pelanggan</label><textarea id="resolution" name="resolution" className="input" defaultValue={r.t.resolution ?? ""} /></div><label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="takeover" defaultChecked={!r.t.assignedTo} />Jadikan saya penanggung jawab</label><div><Submit>Simpan</Submit></div></ActionForm></Panel>}
    </>
  );
}
