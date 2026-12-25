import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ExamForm } from "@/components/exam-form";
import { PageHead } from "@/components/ui";
import { examinationAttempts, examinations } from "@/db/schema";
import { asActor, requireActor } from "@/lib/auth";

export const metadata: Metadata = { title: "Ujian" };
export default async function ExamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const actor = await requireActor("participant");
  const [r] = await asActor(actor, (db) => db.select({ a: examinationAttempts, title: examinations.title }).from(examinationAttempts).innerJoin(examinations, eq(examinations.id, examinationAttempts.examinationId)).where(eq(examinationAttempts.id, id)));
  if (!r) notFound();
  const back = `/portal/pelatihan/${r.a.enrollmentId}#ujian`, left = Math.floor((r.a.expiresAt.getTime() - new Date().getTime()) / 1000);
  if (r.a.status !== "in_progress") redirect(back);
  // Kunci jawaban tidak pernah dikirim ke peramban.
  return <><PageHead title={r.title} /><ExamForm attemptId={id} questions={r.a.questionSet.map(({ key: _key, ...q }) => q)} initial={r.a.answers} secondsLeft={Math.max(0, left)} back={back} /></>;
}
