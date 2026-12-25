import "server-only";
import { sql } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "@/lib/env";
import * as schema from "./schema";

export type Db = NodePgDatabase<typeof schema>;
type DbScope = "staff" | "delivery" | "corporate" | "participant" | "public" | "system";
/** Identitas yang diteruskan ke Row Level Security pada setiap transaksi. */
export type DbIdentity = { scope: DbScope; userId?: string | null; participantId?: string | null; clientId?: string | null; instructorId?: string | null; assessorId?: string | null };

const LOCAL = /@(localhost|127\.0\.0\.1)[:/]/;
/** Koneksi jarak jauh selalu memeriksa sertifikat server, apa pun sslmode pada alamat yang disalin dari Neon. */
export function secureUrl(raw: string): string {
  if (LOCAL.test(raw)) return raw;
  const url = new URL(raw);
  if (["disable", "no-verify"].includes(url.searchParams.get("sslmode") ?? "")) throw new Error("DATABASE_URL jarak jauh tidak boleh mematikan SSL.");
  url.searchParams.set("sslmode", "verify-full");
  return url.toString();
}
const globals = globalThis as unknown as { rticertPool?: Pool };
function pool() {
  if (!globals.rticertPool) {
    // Akun Hostinger berbagi batas proses antarsitus, jadi pool dijaga kecil.
    globals.rticertPool = new Pool({ connectionString: secureUrl(env.databaseUrl()), max: Number(process.env.DB_POOL_MAX ?? 5), idleTimeoutMillis: 20_000, connectionTimeoutMillis: 10_000 });
  }
  return globals.rticertPool;
}

export async function withDb<T>(identity: DbIdentity, run: (db: Db) => Promise<T>): Promise<T> {
  return drizzle(pool(), { schema }).transaction(async (tx) => {
    // Batas waktu dipasang per transaksi karena pooler Neon menolak parameter ini saat koneksi dibuka.
    await tx.execute(sql`select set_config('statement_timeout', '30000', true), set_config('app.scope', ${identity.scope}, true), set_config('app.user_id', ${identity.userId ?? ""}, true),
      set_config('app.participant_id', ${identity.participantId ?? ""}, true), set_config('app.client_id', ${identity.clientId ?? ""}, true),
      set_config('app.instructor_id', ${identity.instructorId ?? ""}, true), set_config('app.assessor_id', ${identity.assessorId ?? ""}, true)`);
    return run(tx as unknown as Db);
  });
}
/** Hanya untuk layanan internal setelah kewenangan pemanggil diperiksa. */
export const asSystem = <T>(run: (db: Db) => Promise<T>, userId?: string) => withDb({ scope: "system", userId }, run);
export const asPublic = <T>(run: (db: Db) => Promise<T>) => withDb({ scope: "public" }, run);
export async function closeDb() {
  await globals.rticertPool?.end();
  globals.rticertPool = undefined;
}
