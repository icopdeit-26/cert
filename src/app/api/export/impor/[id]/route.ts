import { eq } from "drizzle-orm";
import { importJobs } from "@/db/schema";
import { asActor } from "@/lib/auth";
import { apiActor, deny, fileResponse, uuidOr404 } from "@/lib/http";
import { checkImport, IMPORTS } from "@/lib/imports";
import { writeXlsx } from "@/lib/xlsx";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = uuidOr404((await params).id), actor = await apiActor("participants.import", "imports.approve");
  if (actor instanceof Response) return actor;
  const r = await asActor(actor, async (db) => { const [j] = await db.select().from(importJobs).where(eq(importJobs.id, id)); return j ? { j, rows: await checkImport(db, j.kind, j.rows, j.mapping) } : null; });
  if (!r) return deny();
  const head = Object.keys(r.j.rows[0]?.data ?? {}), raw = new Map(r.j.rows.map((x) => [x.row, x.data]));
  return fileResponse(writeXlsx([{ name: "Masalah", head: ["Baris", "Masalah", ...head], rows: r.rows.filter((x) => x.errors.length || x.duplicate).map((x) => [x.row, x.errors.join("; ") || x.duplicate, ...head.map((h) => raw.get(x.row)?.[h])]) }]), `Masalah impor ${IMPORTS[r.j.kind]!.title}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
}
