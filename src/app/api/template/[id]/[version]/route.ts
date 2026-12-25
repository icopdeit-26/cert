import { and, eq } from "drizzle-orm";
import { certificateTemplates, certificateTemplateVersions, files } from "@/db/schema";
import { asActor } from "@/lib/auth";
import { renderCertificate } from "@/lib/certificate-pdf";
import { env } from "@/lib/env";
import { apiActor, deny, fileResponse, uuidOr404 } from "@/lib/http";
import { addMonths, today } from "@/lib/labels";

export async function GET(_: Request, { params }: { params: Promise<{ id: string; version: string }> }) {
  const p = await params, id = uuidOr404(p.id);
  const actor = await apiActor("certificates.read");
  if (actor instanceof Response) return actor;
  const row = await asActor(actor, async (db) => {
    const [v] = await db.select({ v: certificateTemplateVersions, t: certificateTemplates }).from(certificateTemplateVersions).innerJoin(certificateTemplates, eq(certificateTemplates.id, certificateTemplateVersions.templateId)).where(and(eq(certificateTemplateVersions.templateId, id), eq(certificateTemplateVersions.versionNo, Number(p.version) || 0)));
    const [logo] = v?.v.design.partnerLogoFileId ? await db.select({ content: files.content }).from(files).where(eq(files.id, v.v.design.partnerLogoFileId)) : [];
    return v ? { ...v, logo: logo?.content } : null;
  });
  if (!row) return deny();
  const day = today();
  const pdf = await renderCertificate({ certificateNo: "RTI/CONTOH/0000/000000", recipientName: "Nama Peserta Contoh, S.Kom., M.T.", programTitle: "Judul Program Pelatihan yang Cukup Panjang untuk Memeriksa Pemenggalan Baris", heldFrom: day, heldUntil: day, hours: 16, issuedAt: new Date(), validUntil: addMonths(day, 36), issuerName: "RTI Institute", verifyUrl: `${env.appUrl()}/verify`, certificateId: "contoh", templateLabel: `${row.t.code} v${row.v.versionNo}`, competencies: ["Kompetensi contoh pertama", "Kompetensi contoh kedua"], partnerLogo: row.logo, draft: true }, row.v.design);
  return fileResponse(pdf, `Pratinjau ${row.t.code} v${row.v.versionNo}.pdf`, "application/pdf", true);
}
