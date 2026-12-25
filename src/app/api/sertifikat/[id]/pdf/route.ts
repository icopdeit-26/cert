import { eq } from "drizzle-orm";
import { certificateDocuments, certificates } from "@/db/schema";
import { audit } from "@/lib/audit";
import { asActor } from "@/lib/auth";
import { sha256 } from "@/lib/crypto";
import { apiActor, deny, fileResponse, uuidOr404 } from "@/lib/http";

/** Peserta dan perusahaan hanya menemukan dokumen yang diizinkan Row Level Security. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = uuidOr404((await params).id);
  const actor = await apiActor();
  if (actor instanceof Response) return actor;
  if (actor.scope === "delivery" || (actor.scope === "staff" && !actor.perms.has("certificates.read"))) return deny();
  const row = await asActor(actor, async (db) => {
    const [r] = await db.select({ content: certificateDocuments.content, hash: certificates.documentSha256, no: certificates.certificateNo }).from(certificateDocuments).innerJoin(certificates, eq(certificates.id, certificateDocuments.certificateId)).where(eq(certificates.id, id));
    if (r) await audit(db, actor, "certificate.download", "certificates", id);
    return r;
  });
  if (!row) return deny();
  if (sha256(row.content) !== row.hash) { console.error(JSON.stringify({ level: "critical", event: "certificate_hash_mismatch", id })); return Response.json({ error: "Dokumen gagal pemeriksaan integritas. Hubungi administrator." }, { status: 500 }); }
  return fileResponse(row.content, `Sertifikat ${row.no.replace(/\//g, "-")}.pdf`, "application/pdf");
}
