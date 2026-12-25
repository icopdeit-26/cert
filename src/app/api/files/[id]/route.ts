import { and, eq, gte, isNull, lte, or } from "drizzle-orm";
import { asSystem } from "@/db/client";
import { files, trainingMaterials } from "@/db/schema";
import { audit } from "@/lib/audit";
import { asActor } from "@/lib/auth";
import { apiActor, deny, fileResponse, uuidOr404 } from "@/lib/http";

/** Berkas dibuka hanya bila materi yang memuatnya terlihat oleh pengguna dan masa aksesnya berlaku. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = uuidOr404((await params).id);
  const actor = await apiActor();
  if (actor instanceof Response) return actor;
  const now = new Date();
  const [material] = await asActor(actor, (db) => db.select({ id: trainingMaterials.id }).from(trainingMaterials).where(and(eq(trainingMaterials.fileId, id), isNull(trainingMaterials.deletedAt),
    ...(actor.scope === "participant" ? [or(isNull(trainingMaterials.availableFrom), lte(trainingMaterials.availableFrom, now)), or(isNull(trainingMaterials.availableUntil), gte(trainingMaterials.availableUntil, now))] : []))));
  if (!material || (actor.scope === "staff" && !actor.perms.has("batches.read"))) return deny();
  const file = await asSystem(async (db) => { const [f] = await db.select().from(files).where(eq(files.id, id)); await audit(db, actor, "material.download", "training_materials", material.id); return f; });
  return file ? fileResponse(file.content, file.name, file.mime === "application/zip" ? "application/octet-stream" : file.mime) : deny();
}
