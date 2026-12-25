import "server-only";
import { createHmac } from "node:crypto";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { assessmentResults, attendanceRecords, enrollments, integrationConfigs, integrationEvents, participants, trainingBatches, trainingSessions } from "@/db/schema";
import { audit } from "./audit";
import { safeEqual, sha256 } from "./crypto";
import { secret } from "./env";

export const resultsSchema = z.object({
  batchNo: z.string().min(3).max(40),
  participants: z.array(z.object({
    email: z.email().max(160),
    attendance: z.array(z.object({ session: z.number().int().min(1).max(200), status: z.enum(["present", "late", "excused", "absent"]) })).max(200).default([]),
    scores: z.array(z.object({ kind: z.enum(["pre", "post", "quiz", "final"]), score: z.number().min(0).max(100) })).max(4).default([]),
  })).min(1).max(1000),
}).strict();
/** Kunci tiap sistem diturunkan dari satu rahasia induk, sehingga kebocoran satu sistem tidak membuka sistem lain. */
export const integrationKey = (source: string) => createHmac("sha256", secret("INTEGRATION_API_SECRET")).update(`integration:${source}`).digest("hex");
export const signature = (key: string, timestamp: string, body: string) => `sha256=${createHmac("sha256", key).update(`${timestamp}.${body}`).digest("hex")}`;
export function authentic(source: string, headers: Headers, body: string) {
  const ts = headers.get("x-rti-timestamp") ?? "";
  if (!/^\d{10}$/.test(ts) || Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  return safeEqual(headers.get("x-rti-signature") ?? "", signature(integrationKey(source), ts, body));
}
type Outcome = { status: number; body: Record<string, unknown> };
export async function receiveResults(db: Db, source: string, key: string, raw: string): Promise<Outcome> {
  const [config] = await db.select().from(integrationConfigs).where(eq(integrationConfigs.code, source));
  if (!config?.enabled) return { status: 403, body: { error: "integration_disabled" } };
  await db.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`${source}:${key}`}, 0))`);
  const hash = sha256(raw);
  const [seen] = await db.select().from(integrationEvents).where(and(eq(integrationEvents.integration, source), eq(integrationEvents.idempotencyKey, key)));
  if (seen) return seen.requestHash === hash ? { status: 200, body: { ...(seen.response as object), replayed: true } } : { status: 409, body: { error: "idempotency_key_reused" } };
  let json: unknown;
  try { json = JSON.parse(raw); } catch { return { status: 400, body: { error: "invalid_json" } }; }
  const parsed = resultsSchema.safeParse(json);
  if (!parsed.success) return { status: 422, body: { error: "invalid_payload", issues: parsed.error.issues.slice(0, 10).map((i) => ({ path: i.path.join("."), message: i.message })) } };
  const [batch] = await db.select().from(trainingBatches).where(and(eq(trainingBatches.batchNo, parsed.data.batchNo), isNull(trainingBatches.deletedAt))).for("update");
  if (!batch) return { status: 404, body: { error: "batch_not_found" } };
  if (["closed", "cancelled"].includes(batch.status)) return { status: 409, body: { error: "batch_closed" } };
  const sessions = new Map((await db.select().from(trainingSessions).where(and(eq(trainingSessions.batchId, batch.id), isNull(trainingSessions.deletedAt)))).map((s) => [s.sequence, s]));
  const people = new Map((await db.select({ id: enrollments.id, email: sql<string>`lower(${participants.email})` }).from(enrollments).innerJoin(participants, eq(participants.id, enrollments.participantId)).where(and(eq(enrollments.batchId, batch.id), inArray(enrollments.status, ["confirmed"])))).map((r) => [r.email, r.id]));
  const rejected: { email: string; reason: string }[] = [];
  let attendance = 0, scores = 0;
  for (const p of parsed.data.participants) {
    const enrollmentId = people.get(p.email.toLowerCase());
    if (!enrollmentId) { rejected.push({ email: p.email, reason: "not_enrolled" }); continue; }
    for (const a of p.attendance) {
      const s = sessions.get(a.session);
      // Sesi yang sudah divalidasi pengajar tidak ditimpa oleh sistem lain.
      if (!s || s.attendanceValidatedAt || s.startsAt > new Date()) { rejected.push({ email: p.email, reason: `session_${a.session}_unavailable` }); continue; }
      await db.insert(attendanceRecords).values({ sessionId: s.id, enrollmentId, status: a.status, method: source }).onConflictDoUpdate({ target: [attendanceRecords.sessionId, attendanceRecords.enrollmentId], set: { status: a.status, method: source, updatedAt: new Date() } });
      attendance++;
    }
    for (const r of p.scores) { await db.insert(assessmentResults).values({ enrollmentId, kind: r.kind, score: r.score, source: "api", notes: source }).onConflictDoUpdate({ target: [assessmentResults.enrollmentId, assessmentResults.kind], set: { score: r.score, source: "api", notes: source, attemptId: null, updatedAt: new Date() } }); scores++; }
  }
  const body = { batchNo: batch.batchNo, attendance, scores, rejected };
  await db.insert(integrationEvents).values({ integration: source, operation: "results", idempotencyKey: key, requestHash: hash, outcome: rejected.length ? "partial" : "accepted", response: body });
  await audit(db, { userId: null, name: `Integrasi ${source}` }, "integration.results", "training_batches", batch.id, { attendance, scores, rejected: rejected.length });
  return { status: 200, body };
}
