import { and, eq, gte, isNull, lt, ne, sql } from "drizzle-orm";
import { trainingBatches, trainingPrograms, trainingSessions, trainingVenues } from "@/db/schema";
import { asActor } from "@/lib/auth";
import { apiActor, PRIVATE } from "@/lib/http";
import { today } from "@/lib/labels";

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/[,;]/g, "\\$&").replace(/\r?\n/g, "\\n");
/** Baris iCalendar dibatasi 75 oktet sesuai RFC 5545. */
const fold = (line: string) => { const out: string[] = []; let cur = ""; for (const ch of line) { if (Buffer.byteLength(cur + ch) > 73) { out.push(cur); cur = " "; } cur += ch; } out.push(cur); return out.join("\r\n"); };
export async function GET(request: Request) {
  const actor = await apiActor();
  if (actor instanceof Response) return actor;
  const q = new URL(request.url).searchParams.get("bulan") ?? "", month = /^\d{4}-(0[1-9]|1[0-2])$/.test(q) ? q : today().slice(0, 7), [y, m] = month.split("-").map(Number) as [number, number];
  const rows = await asActor(actor, (db) => db.select({ id: trainingSessions.id, topic: trainingSessions.topic, a: trainingSessions.startsAt, b: trainingSessions.endsAt, updated: trainingSessions.updatedAt, title: sql<string>`coalesce(${trainingBatches.title}, ${trainingPrograms.title})`, venue: trainingVenues.name, url: trainingVenues.meetingUrl }).from(trainingSessions).innerJoin(trainingBatches, eq(trainingBatches.id, trainingSessions.batchId)).innerJoin(trainingPrograms, eq(trainingPrograms.id, trainingBatches.programId)).leftJoin(trainingVenues, eq(trainingVenues.id, sql`coalesce(${trainingSessions.venueId}, ${trainingBatches.venueId})`))
    .where(and(isNull(trainingSessions.deletedAt), ne(trainingBatches.status, "cancelled"), gte(trainingSessions.startsAt, new Date(`${month}-01T00:00:00+07:00`)), lt(trainingSessions.startsAt, new Date(Date.UTC(y, m, 1) - 7 * 3_600_000)))).orderBy(trainingSessions.startsAt));
  const body = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//RTI Institute//RTI CERT//ID", "CALSCALE:GREGORIAN", ...rows.flatMap((r) => ["BEGIN:VEVENT", `UID:${r.id}@cert.rtiinstitute.id`, `DTSTAMP:${stamp(r.updated)}`, `DTSTART:${stamp(r.a)}`, `DTEND:${stamp(r.b)}`, `SUMMARY:${esc(r.title)}`, `DESCRIPTION:${esc(r.topic + (r.url ? `\n${r.url}` : ""))}`, ...(r.venue ? [`LOCATION:${esc(r.venue)}`] : []), "END:VEVENT"]), "END:VCALENDAR", ""].map(fold).join("\r\n");
  return new Response(body, { headers: { ...PRIVATE, "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="jadwal-rti-${month}.ics"` } });
}
