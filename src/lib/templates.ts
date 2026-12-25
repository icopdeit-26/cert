import "server-only";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { certificateTemplates, certificateTemplateVersions, type TemplateDesign } from "@/db/schema";
import { audit } from "./audit";
import type { Actor } from "./auth";
import { UserError } from "./errors";

type Who = Pick<Actor, "userId" | "name">;
const hex = z.string().regex(/^#[0-9a-f]{6}$/i, "Warna harus memakai format #RRGGBB.");
export const designSchema = z.object({
  orientation: z.enum(["landscape", "portrait"]), language: z.enum(["id", "en"]), accent: hex, ink: hex,
  heading: z.string().trim().min(5, "Judul sertifikat minimal 5 karakter.").max(60, "Judul sertifikat maksimal 60 karakter."), preamble: z.string().trim().min(3, "Kalimat pembuka wajib diisi.").max(120), statement: z.string().trim().min(5, "Pernyataan wajib diisi.").max(240),
  footer: z.string().trim().max(160), signatories: z.array(z.object({ name: z.string().trim().min(3, "Nama penandatangan minimal 3 karakter.").max(80), title: z.string().trim().min(3, "Jabatan penandatangan wajib diisi.").max(80) })).min(1, "Isi minimal satu penandatangan.").max(3),
  showHours: z.boolean(), showWatermark: z.boolean(), partnerLogoFileId: z.uuid().nullable(),
});
export function parseDesign(input: unknown): TemplateDesign {
  const r = designSchema.safeParse(input);
  if (!r.success) throw new UserError(r.error.issues[0]!.message);
  const lum = (h: string) => { const [a, b, c] = [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }) as [number, number, number]; return 0.2126 * a + 0.7152 * b + 0.0722 * c; };
  if (1.05 / (lum(r.data.ink) + 0.05) < 4.5) throw new UserError("Warna utama terlalu terang. Teks dan bidang QR memerlukan warna yang lebih gelap.");
  return r.data;
}
export async function saveTemplate(db: Db, who: Who, input: { id: string | null; code: string; name: string; certificateType: string; design: TemplateDesign }) {
  if (!/^[A-Z0-9][A-Z0-9-]{1,29}$/.test(input.code)) throw new UserError("Kode template hanya boleh memakai huruf besar, angka, dan tanda hubung.");
  if (input.name.length < 3) throw new UserError("Nama template minimal 3 karakter.");
  let id = input.id;
  if (id) await db.update(certificateTemplates).set({ name: input.name, updatedAt: new Date(), version: sql`${certificateTemplates.version} + 1` }).where(eq(certificateTemplates.id, id));
  else id = (await db.insert(certificateTemplates).values({ code: input.code, name: input.name, certificateType: input.certificateType, createdBy: who.userId }).returning({ id: certificateTemplates.id }))[0]!.id;
  const [last] = await db.select({ n: certificateTemplateVersions.versionNo }).from(certificateTemplateVersions).where(eq(certificateTemplateVersions.templateId, id)).orderBy(desc(certificateTemplateVersions.versionNo)).limit(1);
  const versionNo = (last?.n ?? 0) + 1;
  await db.insert(certificateTemplateVersions).values({ templateId: id, versionNo, design: input.design, createdBy: who.userId });
  await audit(db, who, "template.version", "certificate_templates", id, { versionNo });
  return { id, versionNo };
}
export async function publishTemplate(db: Db, who: Who, id: string, versionNo: number) {
  const [v] = await db.select().from(certificateTemplateVersions).innerJoin(certificateTemplates, eq(certificateTemplates.id, certificateTemplateVersions.templateId)).where(and(eq(certificateTemplateVersions.templateId, id), eq(certificateTemplateVersions.versionNo, versionNo), isNull(certificateTemplates.deletedAt)));
  if (!v) throw new UserError("Versi template tidak ditemukan.");
  if (v.certificate_template_versions.createdBy === who.userId) throw new UserError("Perancang template tidak dapat menerbitkan rancangannya sendiri.");
  await db.update(certificateTemplateVersions).set({ publishedAt: new Date(), publishedBy: who.userId }).where(eq(certificateTemplateVersions.id, v.certificate_template_versions.id));
  await db.update(certificateTemplates).set({ activeVersion: versionNo, status: "published", updatedAt: new Date() }).where(eq(certificateTemplates.id, id));
  await audit(db, who, "template.publish", "certificate_templates", id, { versionNo });
}
