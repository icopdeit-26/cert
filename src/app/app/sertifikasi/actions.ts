"use server";
import { revalidatePath } from "next/cache";
import { attempt, str, type FormState } from "@/lib/action";
import { asActor, requirePerm } from "@/lib/auth";
import { controlCertificate, decide, issueCertificate, submitFollowUp } from "@/lib/certification";
import { explain, UserError } from "@/lib/errors";
import { enqueue } from "@/lib/notify";

export async function decideApplications(stage: "check" | "approve", _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await requirePerm(stage === "check" ? "certification.check" : "certification.approve");
    const accept = str(form, "decision") !== "reject";
    // Tombol Enter di kolom alasan menekan tombol setuju, jadi alasan yang terisi dianggap niat menolak.
    if (accept && str(form, "reason")) throw new UserError("Alasan penolakan terisi. Kosongkan bila Anda ingin menyetujui, atau tekan Tolak.");
    const n = await asActor(actor, (db) => decide(db, actor, form.getAll("ids").map(String), stage, accept, str(form, "reason") || null));
    revalidatePath("/app", "layout");
    return { ok: `${n} pengajuan ${accept ? (stage === "check" ? "diteruskan ke pejabat penyetuju" : "disetujui dan siap diterbitkan") : "ditolak dan dikembalikan ke pengaju"}.` };
  });
}
/** Sampai 25 sertifikat terbit langsung; sisanya dikerjakan antrean agar permintaan tidak melewati batas waktu hosting. */
export async function issueApproved(_: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await requirePerm("certification.issue");
    const ids = [...new Set(form.getAll("ids").map(String))];
    if (!ids.length) throw new UserError("Pilih minimal satu pengajuan.");
    const now = ids.slice(0, 25), later = ids.slice(25);
    if (later.length) await asActor(actor, async (db) => { for (const id of later) await enqueue(db, "certificate.issue", { applicationId: id, actorId: actor.userId, actorName: actor.name }, `issue:${id}`); });
    const failed: string[] = [];
    let issued = 0;
    for (const id of now) try { if ((await issueCertificate(id, actor)).created) issued++; } catch (e) { failed.push(explain(e)); }
    revalidatePath("/app", "layout");
    if (failed.length) return { error: `${issued} sertifikat terbit, ${failed.length} gagal.`, detail: [...new Set(failed)] };
    return { ok: `${issued} sertifikat terbit.${later.length ? ` ${later.length} lainnya masuk antrean.` : ""}` };
  });
}
export async function control(act: "suspend" | "restore" | "revoke", id: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await requirePerm("certificates.control");
    await asActor(actor, (db) => controlCertificate(db, actor, id, act, str(form, "reason")));
    revalidatePath("/app", "layout");
    return { ok: "Status sertifikat diperbarui." };
  });
}
export async function followUp(kind: "reissue" | "renewal", id: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await requirePerm("certification.submit");
    await asActor(actor, (db) => submitFollowUp(db, actor, id, kind, str(form, "reason")));
    revalidatePath("/app", "layout");
    return { ok: "Pengajuan dibuat dan menunggu pemeriksaan." };
  });
}
