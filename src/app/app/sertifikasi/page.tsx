import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, SelectAll, Submit } from "@/components/forms";
import { Badge, Field, PageHead, Panel, Table, Tabs } from "@/components/ui";
import { certificates, certificationApplications, certificationSchemes, enrollments, trainingBatches, users } from "@/db/schema";
import { asActor, can, requirePerm } from "@/lib/auth";
import { fmtDateTime, label } from "@/lib/labels";
import { decideApplications, issueApproved } from "./actions";

export const metadata: Metadata = { title: "Antrean persetujuan" };
const STAGES = [["pending_check", "Pemeriksaan"], ["pending_approval", "Persetujuan"], ["approved", "Siap terbit"], ["rejected", "Ditolak"], ["issued", "Sudah terbit"]] as const;
export default async function QueuePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const actor = await requirePerm("certificates.read");
  const { tahap } = await searchParams;
  const mine = can(actor, "certification.approve") ? "pending_approval" : can(actor, "certification.check") ? "pending_check" : "pending_check";
  const stage = STAGES.some(([k]) => k === tahap) ? tahap! : mine;
  const maker = alias(users, "maker"), checker = alias(users, "checker"), approver = alias(users, "approver");
  const { rows, counts } = await asActor(actor, async (db) => ({
    counts: new Map((await db.select({ s: certificationApplications.status, n: sql<number>`count(*)::int` }).from(certificationApplications).groupBy(certificationApplications.status)).map((r) => [r.s, r.n])),
    rows: await db.select({ id: certificationApplications.id, a: certificationApplications, scheme: certificationSchemes.name, batch: trainingBatches.batchNo, batchId: trainingBatches.id, maker: maker.name, checker: checker.name, approver: approver.name, certificateId: certificates.id }).from(certificationApplications)
      .innerJoin(certificationSchemes, eq(certificationSchemes.id, certificationApplications.schemeId)).innerJoin(maker, eq(maker.id, certificationApplications.makerId)).leftJoin(checker, eq(checker.id, certificationApplications.checkerId)).leftJoin(approver, eq(approver.id, certificationApplications.approverId))
      .leftJoin(enrollments, eq(enrollments.id, certificationApplications.enrollmentId)).leftJoin(trainingBatches, eq(trainingBatches.id, enrollments.batchId)).leftJoin(certificates, eq(certificates.applicationId, certificationApplications.id))
      .where(and(inArray(certificationApplications.status, [stage]))).orderBy(desc(certificationApplications.updatedAt)).limit(200),
  }));
  const act = stage === "pending_check" ? can(actor, "certification.check") : stage === "pending_approval" ? can(actor, "certification.approve") : stage === "approved" ? can(actor, "certification.issue") : false;
  const own = (r: (typeof rows)[number]) => stage !== "approved" && (r.a.makerId === actor.userId || (stage === "pending_approval" && r.a.checkerId === actor.userId));
  return (
    <>
      <PageHead title="Antrean persetujuan" intro="Pengaju, pemeriksa, dan penyetuju harus tiga orang yang berbeda. Aturan ini juga dijaga di database." />
      <Tabs current={stage} items={STAGES.map(([key, l]) => ({ key, label: `${l} (${counts.get(key) ?? 0})`, href: `/app/sertifikasi?tahap=${key}` }))} />
      <Panel flush>
        <ActionForm key={stage} action={stage === "approved" ? issueApproved : decideApplications.bind(null, stage === "pending_approval" ? "approve" : "check")} className="grid gap-4 pb-5">
          <div id="queue"><Table rows={rows} empty="Tidak ada pengajuan pada tahap ini." columns={[
            ...(act ? [{ head: "", cell: (r: (typeof rows)[number]) => (own(r) ? <span title="Anda sudah terlibat pada pengajuan ini">–</span> : <input type="checkbox" name="ids" value={r.id} aria-label={`Pilih ${r.a.certificateName}`} />) }] : []),
            { head: "Nama di sertifikat", cell: (r) => <><span className="font-semibold">{r.a.certificateName}</span><span className="block text-sm text-muted">{label(r.a.kind)}{r.a.round > 1 ? `, pengajuan ke-${r.a.round}` : ""}</span>{r.a.reason && <span className="block text-sm text-muted">{r.a.reason}</span>}</> },
            { head: "Skema dan kelas", cell: (r) => <>{r.scheme}{r.batchId && <Link className="block text-sm font-semibold text-royal hover:underline" href={`/app/kelas/${r.batchId}?bagian=sertifikat`}>{r.batch}</Link>}</> },
            { head: "Bukti kelayakan", cell: (r) => <details><summary className="text-sm font-semibold">{r.a.eligibility.length} syarat terpenuhi</summary><ul className="mt-1 text-sm text-muted">{r.a.eligibility.map((c) => <li key={c.rule}>{c.label}: {c.detail}</li>)}</ul></details> },
            { head: "Jejak", cell: (r) => <span className="text-sm">Diajukan {r.maker}<span className="block text-muted">{fmtDateTime(r.a.submittedAt)}</span>{r.checker && <span className="block">Diperiksa {r.checker}</span>}{r.approver && <span className="block">Disetujui {r.approver}</span>}{r.a.rejectionReason && <span className="block text-bad">{r.a.rejectionReason}</span>}</span> },
            { head: "Status", cell: (r) => (r.certificateId ? <Link className="font-semibold text-royal hover:underline" href={`/app/sertifikat/${r.certificateId}`}>Lihat sertifikat</Link> : <Badge value={r.a.status} />) },
          ]} /></div>
          {act && rows.length > 0 && <div className="grid gap-4 px-5"><SelectAll form="queue" />
            {stage === "approved" ? <div><Submit>Terbitkan yang dipilih</Submit></div> : <><div className="max-w-2xl"><Field label="Alasan penolakan" name="reason" hint="Diisi hanya bila menolak, minimal 10 karakter." /></div><div className="flex flex-wrap gap-2"><Submit name="decision" value="accept">{stage === "pending_check" ? "Teruskan ke penyetuju" : "Setujui"}</Submit><Submit name="decision" value="reject" className="btn btn-bad">Tolak</Submit></div></>}
          </div>}
        </ActionForm>
      </Panel>
    </>
  );
}
