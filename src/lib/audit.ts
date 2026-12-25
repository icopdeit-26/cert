import "server-only";
import { sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { securityEvents } from "@/db/schema";

type Who = { userId: string | null; name: string };
export const SYSTEM: Who = { userId: null, name: "Sistem" };

/** Dipanggil di dalam transaksi yang sama dengan perubahannya: keduanya tersimpan atau keduanya batal. */
export async function audit(db: Db, who: Who, action: string, entity: string, entityId: string | null, detail: Record<string, unknown> = {}) {
  await db.execute(sql`select append_audit(${who.userId}::uuid, ${who.name}, ${action}, ${entity}, ${entityId}, ${JSON.stringify(detail)}::jsonb)`);
}
export async function securityEvent(db: Db, kind: string, severity: "info" | "warning" | "critical", extra: { userId?: string | null; ipHash?: string; detail?: string } = {}) {
  await db.insert(securityEvents).values({ kind, severity, userId: extra.userId ?? null, ipHash: extra.ipHash, detail: extra.detail });
}
