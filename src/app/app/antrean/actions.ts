"use server";
import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { jobs, notifications } from "@/db/schema";
import { attempt, str, type FormState } from "@/lib/action";
import { audit } from "@/lib/audit";
import { asActor, requirePerm } from "@/lib/auth";
import { UserError } from "@/lib/errors";
import { runJobs } from "@/lib/jobs";

export async function runNow(): Promise<FormState> {
  return attempt(async () => { await requirePerm("notifications.write"); const t = await runJobs(20_000); revalidatePath("/app/antrean"); return { ok: `${t.done} selesai, ${t.failed} dijadwalkan ulang, ${t.dead} gagal permanen, ${t.held} tertahan.` }; });
}
export async function retry(_: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await requirePerm("notifications.write"), id = str(form, "id");
    await asActor(actor, async (db) => {
      const [j] = await db.update(jobs).set({ status: "queued", attempts: 0, runAt: new Date(), finishedAt: null }).where(and(eq(jobs.id, id), inArray(jobs.status, ["dead", "queued", "held"]))).returning();
      if (!j) throw new UserError("Pekerjaan tidak dapat dijadwalkan ulang.");
      if (j.type === "email.send") await db.update(notifications).set({ status: "queued" }).where(eq(notifications.id, String(j.payload.notificationId)));
      await audit(db, actor, "job.retry", "jobs", id);
    });
    revalidatePath("/app/antrean");
    return { ok: "Pekerjaan dijadwalkan ulang." };
  });
}
