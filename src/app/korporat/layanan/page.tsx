import { desc } from "drizzle-orm";
import type { Metadata } from "next";
import { ActionForm, Submit } from "@/components/forms";
import { Badge, Field, PageHead, Panel, Select, Table } from "@/components/ui";
import { serviceTickets } from "@/db/schema";
import { asActor, requireActor } from "@/lib/auth";
import { fmtDateTime, label } from "@/lib/labels";
import { corporateTicket } from "../actions";

export const metadata: Metadata = { title: "Permintaan" };
export default async function CorporateService() {
  const actor = await requireActor("corporate"), rows = await asActor(actor, (db) => db.select().from(serviceTickets).orderBy(desc(serviceTickets.createdAt)));
  return <><PageHead title="Permintaan" /><Panel title="Buat permintaan"><ActionForm action={corporateTicket} clear className="grid gap-5"><Select name="kind" label="Jenis" options={["inhouse", "information", "complaint"].map((k) => [k, label(k)])} /><Field label="Judul" name="subject" required minLength={5} maxLength={150} /><div><label className="label" htmlFor="description">Uraian</label><textarea id="description" name="description" className="input" required minLength={15} maxLength={4000} /><p className="hint">Untuk pelatihan in-house, sebutkan topik, perkiraan jumlah peserta, dan rencana waktu.</p></div><div><Submit>Kirim permintaan</Submit></div></ActionForm></Panel>
    <Panel title="Riwayat permintaan" flush><Table rows={rows} empty="Belum ada permintaan." columns={[{ head: "Permintaan", cell: (r) => <><span className="font-semibold">{r.subject}</span><span className="block text-sm text-muted">{r.ticketNo}, {fmtDateTime(r.createdAt)}</span></> }, { head: "Jenis", cell: (r) => label(r.kind) }, { head: "Status", cell: (r) => (r.status === "open" ? <span className="badge text-warn">Diterima</span> : <Badge value={r.status} />) }, { head: "Penyelesaian", cell: (r) => r.resolution ?? "–" }]} /></Panel></>;
}
