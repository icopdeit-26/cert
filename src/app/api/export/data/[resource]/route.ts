import { asActor } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { apiActor, deny, fileResponse } from "@/lib/http";
import { fmtDateTime, today } from "@/lib/labels";
import { listRecords, refLabels, visibleFields } from "@/lib/records";
import { optionLabel, RESOURCES } from "@/lib/resources";
import { writeXlsx } from "@/lib/xlsx";

export async function GET(request: Request, { params }: { params: Promise<{ resource: string }> }) {
  const { resource } = await params, def = RESOURCES[resource];
  if (!def) return deny();
  const actor = await apiActor(def.read);
  if (actor instanceof Response) return actor;
  const q = Object.fromEntries(new URL(request.url).searchParams);
  const fields = visibleFields(def, actor).filter((f) => f.type !== "file" && !(resource === "questions" && f.name === "answerKey"));
  const rows = await asActor(actor, async (db) => {
    const { rows } = await listRecords(db, actor, resource, { q: q.q, where: q, size: 10_000 });
    const refs = await refLabels(db, def, rows, fields);
    await audit(db, actor, "data.export", resource, null, { rows: rows.length });
    return rows.map((r) => fields.map((f) => { const v = r[f.name]; return v == null ? null : f.type === "ref" ? (refs[String(v)] ?? null) : f.type === "select" ? optionLabel(f, String(v)) : f.type === "boolean" ? (v ? "Ya" : "Tidak") : f.type === "datetime" ? fmtDateTime(v as Date) : typeof v === "number" ? v : String(v); }));
  });
  return fileResponse(writeXlsx([{ name: def.title, head: fields.map((f) => f.label), rows }]), `${def.title} ${today()}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
}
