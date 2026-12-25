import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/forms";
import { Field, PageHead, Panel } from "@/components/ui";
import { enrollments, examinationAttempts, examinations, participants } from "@/db/schema";
import { asActor, requirePerm } from "@/lib/auth";
import { fmtDateTime, fmtNumber } from "@/lib/labels";
import { gradeAttempt } from "./actions";

export const metadata: Metadata = { title: "Penilaian ujian" };
export default async function GradePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const actor = await requirePerm("assessments.write");
  const [r] = await asActor(actor, (db) => db.select({ a: examinationAttempts, title: examinations.title, batchId: examinations.batchId, name: participants.fullName }).from(examinationAttempts).innerJoin(examinations, eq(examinations.id, examinationAttempts.examinationId)).innerJoin(enrollments, eq(enrollments.id, examinationAttempts.enrollmentId)).innerJoin(participants, eq(participants.id, enrollments.participantId)).where(eq(examinationAttempts.id, id)));
  if (!r) notFound();
  const written = r.a.questionSet.filter((q) => q.kind !== "choice"), choice = r.a.questionSet.filter((q) => q.kind === "choice"), right = choice.filter((q) => r.a.answers[q.id] === q.key).length;
  return (
    <><PageHead title={r.name} back={{ href: `/app/kelas/${r.batchId}?bagian=nilai`, label: "Kelas" }} intro={`${r.title}, dikumpulkan ${fmtDateTime(r.a.submittedAt)}`} />
      {choice.length > 0 && <Panel title="Pilihan ganda"><p>{right} dari {choice.length} jawaban benar. Bagian ini dinilai otomatis.</p></Panel>}
      {written.length > 0 && <Panel title="Jawaban uraian"><ActionForm action={gradeAttempt.bind(null, id)} className="grid gap-8">{written.map((q, i) => <div key={q.id} className="grid gap-3 border-b border-line pb-6"><p className="font-semibold">{i + 1}. {q.prompt}</p><p className="whitespace-pre-line rounded-lg bg-wash p-4">{r.a.answers[q.id] || "Tidak dijawab"}</p><div className="max-w-40"><Field label={`Nilai (0–${q.points})`} name={`q:${q.id}`} inputMode="decimal" required /></div></div>)}<div><Submit>Simpan penilaian</Submit></div></ActionForm></Panel>}
      {r.a.score !== null && <p className="notice notice-ok">Nilai saat ini {fmtNumber(r.a.score, 2)}.</p>}</>
  );
}
