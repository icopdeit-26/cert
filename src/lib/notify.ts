import "server-only";
import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { jobs, notifications, notificationTemplates } from "@/db/schema";

type Mail = { template: string; to: string; participantId?: string | null; certificateId?: string; key: string; vars: Record<string, string> };
const fill = (text: string, vars: Record<string, string>) => text.replace(/\{\{(\w+)\}\}/g, (_, k: string) => vars[k] ?? "");

/** Email dicatat dan dijadwalkan dalam transaksi pemanggil. Kunci idempotensi mencegah kiriman ganda. */
export async function queueEmail(db: Db, mail: Mail): Promise<boolean> {
  const [template] = await db.select().from(notificationTemplates).where(eq(notificationTemplates.code, mail.template));
  if (!template) throw new Error(`Template notifikasi ${mail.template} belum tersedia. Jalankan ulang aplikasi supaya data referensi terisi.`);
  if (!template.active) return false;
  const [row] = await db.insert(notifications).values({
    templateCode: mail.template, recipientEmail: mail.to, participantId: mail.participantId ?? null, attachmentCertificateId: mail.certificateId ?? null,
    subject: fill(template.subject, mail.vars), body: fill(template.body, mail.vars), idempotencyKey: mail.key,
  }).onConflictDoNothing().returning({ id: notifications.id });
  if (!row) return false;
  await enqueue(db, "email.send", { notificationId: row.id }, `email:${row.id}`);
  return true;
}
export async function enqueue(db: Db, type: string, payload: Record<string, unknown>, key: string, runAt = new Date()) {
  await db.insert(jobs).values({ type, payload, idempotencyKey: key, runAt }).onConflictDoNothing();
  // Hanya terpasang di server (lihat startup.ts); skrip dan uji menjalankan antrean sendiri.
  (globalThis as { rticertKick?: () => void }).rticertKick?.();
}
