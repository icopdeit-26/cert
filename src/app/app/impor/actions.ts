"use server";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { importJobs } from "@/db/schema";
import { attempt, str, type FormState } from "@/lib/action";
import { audit } from "@/lib/audit";
import { asActor, requirePerm } from "@/lib/auth";
import { UserError } from "@/lib/errors";
import { applyImport, createImport, IMPORTS, remapImport } from "@/lib/imports";

export async function upload(_: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await requirePerm("participants.import"), file = form.get("file");
    if (!(file instanceof File) || !file.size) throw new UserError("Pilih berkas .xlsx atau .csv.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const id = await asActor(actor, (db) => createImport(db, actor, str(form, "kind"), file.name, bytes));
    redirect(`/app/impor/${id}`);
  });
}
export async function remap(id: string, kind: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await requirePerm("participants.import");
    await asActor(actor, (db) => remapImport(db, actor, id, Object.fromEntries(IMPORTS[kind]!.fields.map((f) => [f.key, str(form, f.key)]))));
    revalidatePath(`/app/impor/${id}`);
    return { ok: "Pemetaan diperbarui dan seluruh baris diperiksa ulang." };
  });
}
export async function proceed(id: string, act: "submit" | "apply" | "approve" | "reject"): Promise<FormState> {
  return attempt(async () => {
    const actor = await requirePerm(act === "submit" || act === "apply" ? "participants.import" : "imports.approve");
    const n = await asActor(actor, (db) => applyImport(db, actor, id, act));
    revalidatePath("/app", "layout");
    return { ok: act === "submit" ? `${n} baris diajukan ke pejabat penyetuju.` : act === "reject" ? "Impor ditolak." : `${n} baris tersimpan.` };
  });
}
export async function cancel(id: string): Promise<FormState> {
  return attempt(async () => {
    const actor = await requirePerm("participants.import");
    await asActor(actor, async (db) => { const [j] = await db.select().from(importJobs).where(eq(importJobs.id, id)).for("update"); if (!j || j.makerId !== actor.userId || !["preview", "pending_review"].includes(j.status)) throw new UserError("Impor ini tidak dapat dibatalkan."); await db.update(importJobs).set({ status: "cancelled", finishedAt: new Date() }).where(eq(importJobs.id, id)); await audit(db, actor, "import.cancel", "import_jobs", id); });
    redirect("/app/impor");
  });
}
