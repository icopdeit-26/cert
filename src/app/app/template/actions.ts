"use server";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { certificateTemplates, certificateTemplateVersions } from "@/db/schema";
import { attempt, str, type FormState } from "@/lib/action";
import { asActor, requirePerm } from "@/lib/auth";
import { storeFile } from "@/lib/records";
import { parseDesign, publishTemplate, saveTemplate } from "@/lib/templates";

export async function saveDesign(id: string | null, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await requirePerm("templates.write");
    const saved = await asActor(actor, async (db) => {
      const upload = form.get("partnerLogo");
      const [prev] = id ? await db.select({ design: certificateTemplateVersions.design }).from(certificateTemplateVersions).innerJoin(certificateTemplates, eq(certificateTemplates.id, certificateTemplateVersions.templateId)).where(eq(certificateTemplates.id, id)).orderBy(certificateTemplateVersions.versionNo) .then((r) => r.slice(-1)) : [];
      const logo = form.get("removeLogo") === "on" ? null : upload instanceof File && upload.size ? await storeFile(db, actor, upload, ["image/png", "image/jpeg"]) : (prev?.design.partnerLogoFileId ?? null);
      const design = parseDesign({
        ...Object.fromEntries(["orientation", "language", "accent", "ink", "heading", "preamble", "statement", "footer"].map((k) => [k, str(form, k)])),
        signatories: [0, 1, 2].map((i) => ({ name: str(form, `signName${i}`), title: str(form, `signTitle${i}`) })).filter((s) => s.name || s.title),
        showHours: form.get("showHours") === "on", showWatermark: form.get("showWatermark") === "on", partnerLogoFileId: logo,
      });
      return saveTemplate(db, actor, { id, code: str(form, "code").toUpperCase(), name: str(form, "name"), certificateType: str(form, "certificateType"), design });
    });
    revalidatePath("/app/template", "layout");
    if (!id) redirect(`/app/template/${saved.id}`);
    return { ok: `Versi ${saved.versionNo} tersimpan sebagai rancangan. Versi ini baru dipakai setelah diterbitkan pejabat penyetuju.` };
  });
}
export async function publish(id: string, versionNo: number): Promise<FormState> {
  return attempt(async () => {
    const actor = await requirePerm("templates.publish");
    await asActor(actor, (db) => publishTemplate(db, actor, id, versionNo));
    revalidatePath("/app/template", "layout");
    return { ok: "Versi template diterbitkan." };
  });
}
