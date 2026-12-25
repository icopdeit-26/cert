import { desc, eq, sql } from "drizzle-orm";
import { assessmentResults, attendanceRecords, enrollments, participants, trainingBatches, trainingPrograms, trainingSessions } from "@/db/schema";
import { audit } from "@/lib/audit";
import { asActor } from "@/lib/auth";
import { apiActor, deny, fileResponse } from "@/lib/http";
import { label, today } from "@/lib/labels";
import { writeXlsx } from "@/lib/xlsx";

export async function GET() {
  const actor = await apiActor();
  if (actor instanceof Response) return actor;
  if (actor.scope !== "corporate") return deny();
  const rows = await asActor(actor, async (db) => {
    const r = await db.select({ no: participants.participantNo, name: participants.fullName, position: participants.position, title: sql<string>`coalesce(${trainingBatches.title}, ${trainingPrograms.title})`, batch: trainingBatches.batchNo, a: trainingBatches.startsOn, b: trainingBatches.endsOn, status: enrollments.status, present: sql<number>`(select count(*)::int from ${attendanceRecords} r where r.enrollment_id = ${enrollments.id} and r.status in ('present','late'))`, sessions: sql<number>`(select count(*)::int from ${trainingSessions} s where s.batch_id = ${trainingBatches.id} and s.deleted_at is null)`, score: sql<number | null>`(select r.score::float from ${assessmentResults} r where r.enrollment_id = ${enrollments.id} and r.kind = 'final')` }).from(enrollments).innerJoin(participants, eq(participants.id, enrollments.participantId)).innerJoin(trainingBatches, eq(trainingBatches.id, enrollments.batchId)).innerJoin(trainingPrograms, eq(trainingPrograms.id, trainingBatches.programId)).orderBy(desc(trainingBatches.startsOn), participants.fullName);
    await audit(db, actor, "report.export", "corporate", actor.clientId, { rows: r.length });
    return r;
  });
  return fileResponse(writeXlsx([{ name: "Pelatihan pegawai", head: ["Nomor peserta", "Nama", "Jabatan", "Program", "Kelas", "Mulai", "Selesai", "Status", "Sesi hadir", "Jumlah sesi", "Nilai akhir"], rows: rows.map((r) => [r.no, r.name, r.position, r.title, r.batch, r.a, r.b, label(r.status), r.present, r.sessions, r.score]) }]), `Pelatihan pegawai ${today()}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
}
