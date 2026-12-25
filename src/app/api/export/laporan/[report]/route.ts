import { audit } from "@/lib/audit";
import { asActor } from "@/lib/auth";
import { apiActor, deny, fileResponse } from "@/lib/http";
import { label } from "@/lib/labels";
import { readPeriod, REPORTS } from "@/lib/metrics";
import { writeXlsx } from "@/lib/xlsx";

export async function GET(request: Request, { params }: { params: Promise<{ report: string }> }) {
  const key = (await params).report, report = Object.hasOwn(REPORTS, key) ? REPORTS[key]! : null;
  if (!report) return deny();
  const actor = await apiActor("reports.read");
  if (actor instanceof Response) return actor;
  const period = readPeriod(Object.fromEntries(new URL(request.url).searchParams));
  const rows = await asActor(actor, async (db) => { const r = await report.run(db, period); await audit(db, actor, "report.export", key, null, { ...period, rows: r.length }); return r; });
  return fileResponse(writeXlsx([{ name: report.title, head: report.head, rows: rows.map((r) => r.map((v) => (typeof v === "string" && /^[a-z_]+$/.test(v) ? label(v) : v))) }]), `Laporan ${report.title} ${period.from} sampai ${period.to}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
}
