import { and, asc, eq, isNull } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AttendanceQr } from "@/components/attendance-qr";
import { ActionForm, ConfirmAction, SelectAll, Submit } from "@/components/forms";
import { Badge, Facts, Field, PageHead, Panel, Table, Tabs } from "@/components/ui";
import { assessmentResults, assessors, attendanceRecords, competencyAssessments, corporateClients, enrollments, examinationAttempts, examinations, instructors, participants, trainingBatches, trainingEvaluations, trainingPrograms, trainingSessions, trainingVenues, users } from "@/db/schema";
import { asActor, can, requirePerm } from "@/lib/auth";
import { evaluateBatch } from "@/lib/certification";
import { env } from "@/lib/env";
import { fmtDateTime, fmtNumber, fmtRange, label } from "@/lib/labels";
import { attendanceRates } from "@/lib/training";
import { addParticipant, close, decideCompetency, decideMany, replace, saveAttendance, savePreparation, saveScores, setPayment, submitCertificates, toggleValidation } from "../actions";

export const metadata: Metadata = { title: "Kelas" };
const KINDS: [string, string][] = [["pre", "Pre-test"], ["post", "Post-test"], ["quiz", "Kuis"], ["practical", "Praktik"], ["case", "Studi kasus"], ["final", "Ujian akhir"]];
const PREP: [string, string][] = [["instruktur", "Instruktur terkonfirmasi"], ["ruang", "Ruang atau tautan pertemuan siap"], ["materi", "Materi sudah diunggah"], ["undangan", "Undangan peserta terkirim"], ["perangkat", "Perangkat sudah dicoba"], ["konsumsi", "Kebutuhan logistik siap"]];

export default async function ClassPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params, query = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const actor = await requirePerm("batches.read");
  const tab = query.bagian ?? "ringkasan";
  const head = await asActor(actor, async (db) => (await db.select({ b: trainingBatches, p: trainingPrograms, client: corporateClients.name, venue: trainingVenues.name, instructor: instructors.name, assessor: assessors.name, pic: users.name })
    .from(trainingBatches).innerJoin(trainingPrograms, eq(trainingPrograms.id, trainingBatches.programId)).leftJoin(corporateClients, eq(corporateClients.id, trainingBatches.clientId)).leftJoin(trainingVenues, eq(trainingVenues.id, trainingBatches.venueId)).leftJoin(instructors, eq(instructors.id, trainingBatches.instructorId)).leftJoin(assessors, eq(assessors.id, trainingBatches.assessorId)).leftJoin(users, eq(users.id, trainingBatches.coordinatorId))
    .where(and(eq(trainingBatches.id, id), isNull(trainingBatches.deletedAt))))[0]);
  if (!head) notFound();
  const { b, p } = head;
  const path = `/app/kelas/${id}`, open = !["closed", "cancelled"].includes(b.status);
  const tabs = [["ringkasan", "Ringkasan"], ["peserta", "Peserta"], ["kehadiran", "Kehadiran"], ...(can(actor, "assessments.read") ? [["nilai", "Penilaian"]] : []), ...(can(actor, "competency.decide") || can(actor, "certification.submit") ? [["kompetensi", "Kompetensi"]] : []), ...(can(actor, "evaluations.read") ? [["evaluasi", "Evaluasi"]] : []), ...(actor.scope === "staff" && can(actor, "certificates.read") ? [["sertifikat", "Sertifikat"]] : [])] as [string, string][];
  return (
    <>
      <PageHead title={b.title ?? p.title} back={{ href: "/app/data/batches", label: "Kelas dan jadwal" }} intro={<span className="flex flex-wrap items-center gap-x-4 gap-y-1"><span>{b.batchNo}</span><span>{fmtRange(b.startsOn, b.endsOn)}</span><Badge value={b.status} /></span>}>
        {can(actor, "batches.write") && open && <Link className="btn btn-line" href={`/app/data/batches/${id}`}>Ubah kelas</Link>}
      </PageHead>
      <Tabs current={tab} items={tabs.map(([key, l]) => ({ key, label: l, href: `${path}?bagian=${key}` }))} />
      {tab === "ringkasan" && (await summary())}
      {tab === "peserta" && (await people())}
      {tab === "kehadiran" && (await attendance())}
      {tab === "nilai" && (await scoresTab())}
      {tab === "kompetensi" && (await competency())}
      {tab === "evaluasi" && can(actor, "evaluations.read") && (await evaluations())}
      {tab === "sertifikat" && actor.scope === "staff" && (await certificatesTab())}
    </>
  );

  async function summary() {
    const sessions = await asActor(actor, (db) => db.select({ id: trainingSessions.id, sequence: trainingSessions.sequence, topic: trainingSessions.topic, startsAt: trainingSessions.startsAt, endsAt: trainingSessions.endsAt, validated: trainingSessions.attendanceValidatedAt }).from(trainingSessions).where(and(eq(trainingSessions.batchId, id), isNull(trainingSessions.deletedAt))).orderBy(asc(trainingSessions.startsAt)));
    return (
      <>
        <Panel title="Informasi kelas"><Facts items={[["Program", p.title], ["Jenis dan metode", `${label(b.trainingType)}, ${label(b.method).toLowerCase()}`], ["Perusahaan", head!.client], ["Instruktur utama", head!.instructor], ["Asesor", head!.assessor], ["Penanggung jawab", head!.pic], ["Lokasi", head!.venue], ["Kapasitas", `${b.capacity} peserta`], ...(b.minutes ? [["Berita acara", b.minutes] as [string, string]] : [])]} /></Panel>
        <Panel title="Jadwal sesi" flush action={can(actor, "batches.write") && open ? <Link className="btn btn-line btn-sm" href={`/app/data/sessions/baru?batchId=${id}&sequence=${sessions.length + 1}&kembali=${path}`}>Tambah sesi</Link> : undefined}>
          <Table rows={sessions} empty="Belum ada sesi. Kehadiran dan penutupan kelas memerlukan minimal satu sesi." columns={[{ head: "Sesi", cell: (s) => s.sequence }, { head: "Topik", cell: (s) => (can(actor, "batches.write") ? <Link className="font-semibold text-royal hover:underline" href={`/app/data/sessions/${s.id}`}>{s.topic}</Link> : s.topic) }, { head: "Mulai", cell: (s) => fmtDateTime(s.startsAt) }, { head: "Selesai", cell: (s) => fmtDateTime(s.endsAt) }, { head: "Kehadiran", cell: (s) => (s.validated ? <span className="badge text-ok">Tervalidasi</span> : <span className="badge text-muted">Belum divalidasi</span>) }]} />
        </Panel>
        {can(actor, "batches.write") && open && (
          <Panel title="Persiapan dan penutupan">
            <ActionForm action={savePreparation.bind(null, id)}><fieldset className="grid gap-2 sm:grid-cols-2"><legend className="label">Checklist persiapan</legend>{PREP.map(([k, l]) => <label key={k} className="flex min-h-11 items-center gap-3"><input type="checkbox" name={k} defaultChecked={b.preparation[k]} />{l}</label>)}</fieldset><div><Submit className="btn btn-line">Simpan checklist</Submit></div></ActionForm>
            <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5"><p className="max-w-xl text-muted">Menutup kelas mengunci kehadiran dan nilai, membuat riwayat belajar, lalu membuka pengajuan sertifikat.</p><ConfirmAction action={close.bind(null, id)} fields={{}} trigger="Tutup kelas" className="btn btn-primary" title="Tutup kelas ini?" text="Kehadiran dan nilai tidak dapat diubah lagi setelah kelas ditutup." reason="Berita acara pelaksanaan" confirm="Tutup kelas" /></div>
          </Panel>
        )}
      </>
    );
  }
  async function people() {
    const rows = await asActor(actor, (db) => db.select({ id: enrollments.id, no: enrollments.registrationNo, status: enrollments.status, payment: enrollments.paymentStatus, channel: enrollments.channel, name: participants.fullName, email: participants.email, institution: participants.institution, participantId: participants.id }).from(enrollments).innerJoin(participants, eq(participants.id, enrollments.participantId)).where(eq(enrollments.batchId, id)).orderBy(participants.fullName));
    const taken = rows.filter((r) => ["pending", "confirmed", "completed"].includes(r.status)).length;
    const pick = (can(actor, "enrollments.approve") || can(actor, "commercial.write")) && open;
    return (
      <>
        {can(actor, "enrollments.write") && open && <Panel title="Daftarkan peserta"><ActionForm action={addParticipant.bind(null, id)} clear className="grid gap-4"><div className="flex flex-wrap items-end gap-3"><div className="min-w-64 flex-1"><Field label="Email atau nomor peserta" name="participant" required /></div><Submit>Daftarkan</Submit></div><p className="hint">Belum ada datanya? <Link className="font-semibold text-royal underline" href={`/app/data/participants/baru?kembali=${path}`}>Tambah peserta baru</Link> atau <Link className="font-semibold text-royal underline" href="/app/impor">impor dari Excel</Link>.</p></ActionForm></Panel>}
        <Panel title="Daftar peserta" note={`${taken} dari ${b.capacity} kursi terisi`} flush>
          <div id="people"><Table rows={rows} empty="Belum ada pendaftar." columns={[...(pick ? [{ head: "", cell: (r: (typeof rows)[number]) => <label className="flex min-h-8 items-center gap-2"><input form="decision" type="checkbox" name="ids" value={r.id} aria-label={`Pilih ${r.name}`} /></label> }] : []),
            { head: "Nama", cell: (r) => <>{can(actor, "participants.read") ? <Link className="font-semibold text-royal hover:underline" href={`/app/peserta/${r.participantId}`}>{r.name}</Link> : <span className="font-semibold">{r.name}</span>}<span className="block text-sm text-muted">{r.no}</span></> }, { head: "Institusi", cell: (r) => r.institution ?? "–" }, { head: "Jalur", cell: (r) => label(r.channel) }, { head: "Pembayaran", cell: (r) => <Badge value={r.payment} /> }, { head: "Status", cell: (r) => <Badge value={r.status} /> }, ...(can(actor, "enrollments.approve") && open ? [{ head: "", cell: (r: (typeof rows)[number]) => (r.status === "confirmed" ? <ConfirmAction action={replace.bind(null, id, r.id)} fields={{}} trigger="Ganti" title={`Gantikan ${r.name}?`} text="Pengganti langsung dikonfirmasi dan mewarisi status pembayaran. Tidak berlaku bila kehadiran sudah tercatat." input={{ name: "participant", label: "Email atau nomor peserta pengganti" }} reason="Alasan penggantian" confirm="Gantikan" /> : null) }] : [])]} /></div>
          {pick && rows.length > 0 && <div className="border-t border-line p-5"><SelectAll form="people" />
            {can(actor, "enrollments.approve") && decision()}
            {can(actor, "commercial.write") && !can(actor, "enrollments.approve") && paymentForm()}
          </div>}
        </Panel>
      </>
    );
  }
  function decision() {
    return <ActionForm action={decideMany.bind(null, id)} label="Keputusan pendaftaran" className="mt-3 grid gap-4" formId="decision"><div className="grid gap-4 sm:grid-cols-[14rem_1fr]"><div><label className="label" htmlFor="decision-select">Keputusan</label><select id="decision-select" name="decision" className="input"><option value="confirmed">Konfirmasi</option><option value="rejected">Tolak</option><option value="cancelled">Batalkan</option></select></div><Field label="Alasan" name="reason" maxLength={500} hint="Wajib untuk penolakan dan pembatalan. Peserta menerima alasan ini lewat email." /></div><div><Submit>Terapkan ke yang dipilih</Submit></div></ActionForm>;
  }
  function paymentForm() {
    return <ActionForm action={setPayment.bind(null, id)} formId="decision" className="mt-3 grid gap-4"><div><Submit>Tandai lunas atau dijamin</Submit></div></ActionForm>;
  }
  async function attendance() {
    const data = await asActor(actor, async (db) => {
      const sessions = await db.select().from(trainingSessions).where(and(eq(trainingSessions.batchId, id), isNull(trainingSessions.deletedAt))).orderBy(asc(trainingSessions.startsAt));
      const people = (await db.select({ id: enrollments.id, name: participants.fullName, status: enrollments.status }).from(enrollments).innerJoin(participants, eq(participants.id, enrollments.participantId)).where(eq(enrollments.batchId, id)).orderBy(participants.fullName)).filter((r) => ["confirmed", "completed"].includes(r.status));
      const records = await db.select({ s: attendanceRecords.sessionId, e: attendanceRecords.enrollmentId, status: attendanceRecords.status, method: attendanceRecords.method, at: attendanceRecords.checkInAt }).from(attendanceRecords).innerJoin(enrollments, eq(enrollments.id, attendanceRecords.enrollmentId)).where(eq(enrollments.batchId, id));
      return { sessions, people, records, rates: await attendanceRates(db, id) };
    });
    const session = data.sessions.find((s) => s.id === query.sesi) ?? data.sessions[0];
    if (!session) return <Panel><p className="text-muted">Tambahkan sesi pada bagian Ringkasan sebelum mencatat kehadiran.</p></Panel>;
    const locked = Boolean(session.attendanceValidatedAt) || !open || !can(actor, "attendance.write");
    const mark = new Map(data.records.filter((r) => r.s === session.id).map((r) => [r.e, r]));
    return (
      <>
        <nav aria-label="Pilih sesi" className="mb-5 flex flex-wrap gap-2">{data.sessions.map((s) => <Link key={s.id} href={`${path}?bagian=kehadiran&sesi=${s.id}`} aria-current={s.id === session.id ? "page" : undefined} className={`btn btn-sm ${s.id === session.id ? "btn-primary" : "btn-line"}`}>Sesi {s.sequence}{s.attendanceValidatedAt ? " ✓" : ""}</Link>)}</nav>
        <Panel title={session.topic} note={`${fmtDateTime(session.startsAt)} sampai ${fmtDateTime(session.endsAt)}`} flush action={session.attendanceValidatedAt ? <span className="badge text-ok">Tervalidasi</span> : undefined}>
          <ActionForm key={session.id + String(session.attendanceValidatedAt)} action={saveAttendance.bind(null, id, session.id)} className="grid gap-4 pb-5">
            <Table rows={data.people} empty="Belum ada peserta terkonfirmasi." columns={[{ head: "Peserta", cell: (r) => <span className="font-semibold">{r.name}</span> }, { head: "Kehadiran sesi ini", cell: (r) => (locked ? (mark.get(r.id) ? <Badge value={mark.get(r.id)!.status} /> : "Belum dicatat") : <select name={`s:${r.id}`} aria-label={`Kehadiran ${r.name}`} defaultValue={mark.get(r.id)?.status ?? "present"} className="input max-w-44">{["present", "late", "excused", "absent"].map((v) => <option key={v} value={v}>{label(v)}</option>)}</select>) }, { head: "Sumber", cell: (r) => (mark.get(r.id)?.method === "qr" ? `QR, ${fmtDateTime(mark.get(r.id)!.at)}` : mark.get(r.id) ? "Manual" : "–") }, { head: "Total kehadiran", num: true, cell: (r) => `${fmtNumber(data.rates.get(r.id) ?? 0, 1)}%` }]} />
            {!locked && data.people.length > 0 && <div className="px-5"><Submit>Simpan kehadiran</Submit></div>}
          </ActionForm>
          {can(actor, "attendance.write") && open && <div className="grid gap-5 border-t border-line p-5">{!session.attendanceValidatedAt && <AttendanceQr sessionId={session.id} origin={env.appUrl()} />}<div><ConfirmAction action={toggleValidation.bind(null, id, session.id, !session.attendanceValidatedAt) as never} fields={{}} className="btn btn-line" trigger={session.attendanceValidatedAt ? "Buka validasi" : "Validasi kehadiran"} title={session.attendanceValidatedAt ? "Buka validasi sesi ini?" : "Validasi kehadiran sesi ini?"} text={session.attendanceValidatedAt ? "Kehadiran dapat diubah lagi sampai divalidasi ulang." : "Setelah divalidasi, kehadiran sesi ini terkunci dan dipakai untuk kelayakan sertifikat."} confirm={session.attendanceValidatedAt ? "Buka validasi" : "Validasi"} /></div></div>}
        </Panel>
      </>
    );
  }
  async function scoresTab() {
    const kind = KINDS.some(([k]) => k === query.jenis) ? query.jenis! : "final";
    const rows = await asActor(actor, async (db) => {
      const people = (await db.select({ id: enrollments.id, name: participants.fullName, status: enrollments.status }).from(enrollments).innerJoin(participants, eq(participants.id, enrollments.participantId)).where(eq(enrollments.batchId, id)).orderBy(participants.fullName)).filter((r) => ["confirmed", "completed"].includes(r.status));
      const scores = await db.select({ e: assessmentResults.enrollmentId, kind: assessmentResults.kind, score: assessmentResults.score, source: assessmentResults.source }).from(assessmentResults).innerJoin(enrollments, eq(enrollments.id, assessmentResults.enrollmentId)).where(eq(enrollments.batchId, id));
      return people.map((q) => ({ ...q, scores: Object.fromEntries(scores.filter((s) => s.e === q.id).map((s) => [s.kind, s])) }));
    });
    const edit = can(actor, "assessments.write") && open;
    const waiting = can(actor, "assessments.write") ? await asActor(actor, (db) => db.select({ id: examinationAttempts.id, name: participants.fullName, title: examinations.title }).from(examinationAttempts).innerJoin(examinations, eq(examinations.id, examinationAttempts.examinationId)).innerJoin(enrollments, eq(enrollments.id, examinationAttempts.enrollmentId)).innerJoin(participants, eq(participants.id, enrollments.participantId)).where(and(eq(examinations.batchId, id), eq(examinationAttempts.status, "needs_grading")))) : [];
    return (
      <>
      {waiting.length > 0 && <Panel title="Ujian menunggu penilaian" flush><Table rows={waiting} empty="" columns={[{ head: "Peserta", cell: (r) => <Link className="font-semibold text-royal hover:underline" href={`/app/ujian/${r.id}`}>{r.name}</Link> }, { head: "Ujian", cell: (r) => r.title }]} /></Panel>}
      <Panel title="Nilai peserta" note="Kelayakan memakai nilai ujian akhir. Bila tidak ada, sistem memakai post-test." flush action={can(actor, "assessments.write") && open ? <Link className="btn btn-line btn-sm" href={`/app/data/exams/baru?batchId=${id}&kembali=${path}`}>Buat ujian daring</Link> : undefined}>
        <nav aria-label="Jenis penilaian" className="flex flex-wrap gap-2 border-b border-line p-5">{KINDS.map(([k, l]) => <Link key={k} href={`${path}?bagian=nilai&jenis=${k}`} aria-current={k === kind ? "page" : undefined} className={`btn btn-sm ${k === kind ? "btn-primary" : "btn-line"}`}>{l}</Link>)}</nav>
        <ActionForm key={kind} action={saveScores.bind(null, id, kind)} className="grid gap-4 pb-5">
          <Table rows={rows} empty="Belum ada peserta terkonfirmasi." columns={[{ head: "Peserta", cell: (r) => <span className="font-semibold">{r.name}</span> }, { head: "Nilai (0–100)", cell: (r) => (edit ? <input name={`n:${r.id}`} aria-label={`Nilai ${r.name}`} defaultValue={r.scores[kind]?.score ?? ""} inputMode="decimal" className="input max-w-28" /> : fmtNumber(r.scores[kind]?.score, 2)) }, { head: "Sumber", cell: (r) => (r.scores[kind] ? { manual: "Manual", exam: "Ujian daring", api: "Integrasi" }[r.scores[kind]!.source] ?? r.scores[kind]!.source : "–") }]} />
          {edit && rows.length > 0 && <div className="px-5"><Submit>Simpan nilai</Submit></div>}
        </ActionForm>
      </Panel>
      </>
    );
  }
  async function competency() {
    const rows = await asActor(actor, (db) => db.select({ id: enrollments.id, name: participants.fullName, status: enrollments.status, d: competencyAssessments }).from(enrollments).innerJoin(participants, eq(participants.id, enrollments.participantId)).leftJoin(competencyAssessments, eq(competencyAssessments.enrollmentId, enrollments.id)).where(eq(enrollments.batchId, id)).orderBy(participants.fullName));
    const active = rows.filter((r) => ["confirmed", "completed"].includes(r.status)), waiting = active.filter((r) => !r.d || r.d.appealStatus === "under_review");
    return (
      <>
        <Panel title="Keputusan asesmen" flush><Table rows={active} empty="Belum ada peserta terkonfirmasi." columns={[{ head: "Peserta", cell: (r) => <span className="font-semibold">{r.name}</span> }, { head: "Keputusan", cell: (r) => (r.d ? <Badge value={r.d.decision} /> : "Belum dinilai") }, { head: "Bukti", cell: (r) => r.d?.evidence ?? "–" }, { head: "Banding", cell: (r) => (r.d && r.d.appealStatus !== "none" ? <><Badge value={r.d.appealStatus} /><span className="block text-sm text-muted">{r.d.appealReason}</span></> : "–") }]} /></Panel>
        {can(actor, "competency.decide") && waiting.length > 0 && <Panel title="Catat keputusan"><ActionForm action={decideCompetency.bind(null, id)} clear className="grid gap-4 md:grid-cols-2"><div><label className="label" htmlFor="enrollmentId">Peserta</label><select id="enrollmentId" name="enrollmentId" className="input">{waiting.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></div><div><label className="label" htmlFor="cdecision">Keputusan</label><select id="cdecision" name="decision" className="input"><option value="competent">Kompeten</option><option value="not_yet">Belum kompeten</option></select></div><div className="md:col-span-2"><label className="label" htmlFor="evidence">Bukti kompetensi</label><textarea id="evidence" name="evidence" className="input" required minLength={20} /></div><div className="md:col-span-2"><Field label="Catatan untuk peserta" name="notes" /></div><div><Submit>Simpan keputusan</Submit></div></ActionForm></Panel>}
      </>
    );
  }
  async function evaluations() {
    const rows = await asActor(actor, (db) => db.select().from(trainingEvaluations).where(eq(trainingEvaluations.batchId, id)));
    const avg = (f: (r: (typeof rows)[number]) => number) => `${fmtNumber(rows.reduce((n, r) => n + f(r), 0) / rows.length, 2)} dari 5`;
    // Nama peserta tidak ditampilkan agar masukan tetap jujur.
    return rows.length === 0 ? <Panel><p className="text-muted">Belum ada evaluasi. Formulir dibuka untuk peserta pada hari terakhir pelatihan.</p></Panel> : (
      <>
        <Panel title="Ringkasan" note={`${rows.length} responden`}><Facts items={[["Kepuasan keseluruhan", avg((r) => r.overallScore)], ["Net Promoter Score", fmtNumber((rows.filter((r) => r.nps >= 9).length - rows.filter((r) => r.nps <= 6).length) / rows.length * 100, 0)], ["Isi program", avg((r) => r.programScore)], ["Instruktur", avg((r) => r.instructorScore)], ["Materi", avg((r) => r.materialScore)], ["Fasilitas atau platform", avg((r) => r.facilityScore)]]} /></Panel>
        <Panel title="Masukan peserta" note="Ditampilkan tanpa nama" flush><Table rows={rows.filter((r) => r.feedback || r.recommendation)} empty="Belum ada masukan tertulis." columns={[{ head: "Masukan", cell: (r) => r.feedback ?? "–" }, { head: "Topik berikutnya", cell: (r) => r.recommendation ?? "–" }]} /></Panel>
      </>
    );
  }
  async function certificatesTab() {
    const { candidates, scheme } = await asActor(actor, (db) => evaluateBatch(db, id));
    const ready = candidates.filter((c) => c.eligible && (!c.application || c.application.status === "rejected"));
    const rows = candidates.map((c) => ({ ...c, id: c.enrollmentId }));
    return (
      <Panel title="Kelayakan sertifikat" note={scheme ? `Skema ${scheme.name}` : "Program ini belum memiliki skema sertifikat."} flush>
        <ActionForm action={submitCertificates.bind(null, id)} className="grid gap-4 pb-5">
          <div id="cert-list"><Table rows={rows} empty="Belum ada peserta terkonfirmasi." columns={[{ head: "", cell: (r) => (can(actor, "certification.submit") && r.eligible && (!r.application || r.application.status === "rejected") ? <input type="checkbox" name="ids" value={r.id} aria-label={`Pilih ${r.name}`} /> : null) }, { head: "Peserta", cell: (r) => <><span className="font-semibold">{r.name}</span><span className="block text-sm text-muted">{r.participantNo}</span></> }, { head: "Kehadiran", num: true, cell: (r) => `${fmtNumber(r.attendance, 1)}%` }, { head: "Nilai akhir", num: true, cell: (r) => fmtNumber(r.score, 2) },
            { head: "Kelayakan", cell: (r) => (r.eligible ? <span className="badge text-ok">Memenuhi syarat</span> : <details><summary className="badge text-warn">{r.checks.filter((c) => !c.passed).length} syarat belum terpenuhi</summary><ul className="mt-1 text-sm text-muted">{r.checks.filter((c) => !c.passed).map((c) => <li key={c.rule}>{c.label}: {c.detail}</li>)}</ul></details>) }, { head: "Pengajuan", cell: (r) => (r.certificateId ? <Link className="font-semibold text-royal hover:underline" href={`/app/sertifikat/${r.certificateId}`}>Lihat sertifikat</Link> : r.application ? <><Badge value={r.application.status} />{r.application.rejectionReason && <span className="block text-sm text-muted">{r.application.rejectionReason}</span>}</> : "Belum diajukan") }]} /></div>
          {can(actor, "certification.submit") && ready.length > 0 && <div className="flex flex-wrap items-center gap-4 px-5"><SelectAll form="cert-list" /><Submit>Ajukan sertifikat</Submit></div>}
        </ActionForm>
      </Panel>
    );
  }
}
