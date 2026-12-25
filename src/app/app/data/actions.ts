"use server";
import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import type { Db } from "@/db/client";
import { enrollments, trainingBatches, trainingSessions, trainingVenues } from "@/db/schema";
import { attempt, type FormState } from "@/lib/action";
import { asActor, requirePerm, type Actor } from "@/lib/auth";
import { UserError } from "@/lib/errors";
import { nextNumber } from "@/lib/numbering";
import { archiveRecord, saveRecord } from "@/lib/records";
import { RESOURCES } from "@/lib/resources";
import { notifyScheduleChange, scheduleConflicts } from "@/lib/training";

/** Aturan bisnis yang memerlukan pembacaan data lain sebelum menyimpan. */
async function verify(db: Db, actor: Actor, key: string, id: string | null, v: Record<string, unknown>) {
  if (key === "batches") {
    const [current] = id ? await db.select().from(trainingBatches).where(eq(trainingBatches.id, id)) : [];
    if (current?.status === "closed") throw new UserError("Kelas sudah ditutup dan tidak dapat diubah.");
    if (v.status === "closed") throw new UserError("Tutup kelas melalui halaman kelas agar kehadiran dan riwayat belajar ikut diproses.");
    if (v.trainingType === "corporate" && !v.clientId) throw new UserError("Pilih perusahaan untuk kelas korporat.");
    if (v.trainingType === "public" && v.clientId) throw new UserError("Kelas publik tidak terikat pada satu perusahaan. Kosongkan perusahaan atau pilih jenis korporat.");
    if (id) {
      const [n] = await db.select({ n: sql<number>`count(*)::int` }).from(enrollments).where(and(eq(enrollments.batchId, id), eq(enrollments.status, "confirmed")));
      if (Number(v.capacity) < n!.n) throw new UserError(`Kapasitas tidak boleh kurang dari ${n!.n} peserta yang sudah terkonfirmasi.`);
      const sessions = await db.select().from(trainingSessions).where(and(eq(trainingSessions.batchId, id), sql`${trainingSessions.deletedAt} is null and ${trainingSessions.endsAt} > now()`));
      if (current && (v.instructorId !== current.instructorId || v.venueId !== current.venueId)) for (const s of sessions) {
        const clash = await scheduleConflicts(db, { id: s.id, batchId: id, startsAt: s.startsAt, endsAt: s.endsAt, instructorId: s.instructorId ?? (v.instructorId as string | null), venueId: s.venueId ?? (v.venueId as string | null) });
        if (clash.length) throw new UserError(clash[0]!);
      }
    }
    if (v.venueId) {
      const [venue] = await db.select().from(trainingVenues).where(eq(trainingVenues.id, String(v.venueId)));
      if (venue?.capacity && Number(v.capacity) > venue.capacity) throw new UserError(`Kapasitas kelas melebihi kapasitas ${venue.name} (${venue.capacity}).`);
    }
  }
  if (key === "sessions") {
    const [batch] = await db.select().from(trainingBatches).where(eq(trainingBatches.id, String(v.batchId)));
    if (!batch || ["closed", "cancelled"].includes(batch.status)) throw new UserError("Sesi tidak dapat diubah karena kelas sudah ditutup atau dibatalkan.");
    if (id) { const [s] = await db.select().from(trainingSessions).where(eq(trainingSessions.id, id)); if (s?.attendanceValidatedAt) throw new UserError("Kehadiran sesi ini sudah divalidasi, jadi jadwalnya terkunci."); }
    const starts = v.startsAt as Date, ends = v.endsAt as Date;
    const day = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(d);
    if (day(starts) < batch.startsOn || day(ends) > batch.endsOn) throw new UserError("Sesi harus berada di dalam rentang tanggal kelas.");
    const clash = await scheduleConflicts(db, { id, batchId: batch.id, startsAt: starts, endsAt: ends, instructorId: v.instructorId as string | null, venueId: v.venueId as string | null });
    if (clash.length) throw new UserError(clash.join(" "));
  }
  if (key === "materials" && !id && !v.fileId && !v.url) throw new UserError("Unggah berkas atau isi tautan materi.");
}
export async function save(key: string, id: string | null, back: string | null, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const def = RESOURCES[key];
    if (!def) notFound();
    const actor = await requirePerm(def.write);
    const saved = await asActor(actor, async (db) => {
      const extra = key === "participants" && !id ? { participantNo: await nextNumber(db, "participant"), source: "admin" } : {};
      const [before] = key === "sessions" && id ? await db.select({ startsAt: trainingSessions.startsAt, endsAt: trainingSessions.endsAt, version: trainingSessions.version }).from(trainingSessions).where(eq(trainingSessions.id, id)) : [];
      const recordId = await saveRecord(db, actor, key, id, form, extra, (v) => verify(db, actor, key, id, v));
      if (before) await notifyScheduleChange(db, recordId, before, before.version + 1);
      return recordId;
    });
    revalidatePath("/app", "layout");
    if (!id) redirect(back ?? (def.detailPath ? `${def.detailPath}/${saved}` : `/app/data/${key}/${saved}`));
    return { ok: "Perubahan tersimpan." };
  });
}
export async function archive(key: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const def = RESOURCES[key];
    if (!def) notFound();
    const actor = await requirePerm(def.write);
    const id = String(form.get("id"));
    await asActor(actor, async (db) => {
      if (key === "batches") {
        const [n] = await db.select({ n: sql<number>`count(*)::int` }).from(enrollments).where(and(eq(enrollments.batchId, id), inArray(enrollments.status, ["pending", "waitlisted", "confirmed", "completed"])));
        if (n!.n) throw new UserError("Kelas yang memiliki peserta tidak dapat diarsipkan. Batalkan kelas dan pendaftarannya lebih dulu.");
      }
      if (key === "sessions") { const [s] = await db.select().from(trainingSessions).where(eq(trainingSessions.id, id)); if (s?.attendanceValidatedAt) throw new UserError("Sesi yang kehadirannya sudah divalidasi tidak dapat diarsipkan."); }
      await archiveRecord(db, actor, key, id);
    });
    revalidatePath("/app", "layout");
    redirect(`/app/data/${key}`);
  });
}
