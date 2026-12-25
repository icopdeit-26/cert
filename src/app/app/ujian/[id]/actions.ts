"use server";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { examinationAttempts } from "@/db/schema";
import { attempt, type FormState } from "@/lib/action";
import { asActor, requirePerm } from "@/lib/auth";
import { UserError } from "@/lib/errors";
import { grade } from "@/lib/exams";

export async function gradeAttempt(id: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await requirePerm("assessments.write");
    const manual = Object.fromEntries([...form].filter(([k]) => k.startsWith("q:")).map(([k, v]) => [k.slice(2), String(v).trim() === "" ? NaN : Number(String(v).replace(",", "."))]));
    const r = await asActor(actor, async (db) => { const [a] = await db.select({ s: examinationAttempts.status }).from(examinationAttempts).where(eq(examinationAttempts.id, id)); if (!a || a.s === "in_progress") throw new UserError("Ujian belum dikumpulkan."); return grade(db, actor, id, manual); });
    revalidatePath("/app", "layout");
    return { ok: `Nilai ${r.score} tersimpan.` };
  });
}
