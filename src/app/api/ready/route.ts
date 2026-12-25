import { sql } from "drizzle-orm";
import { asSystem } from "@/db/client";
import { env, secret } from "@/lib/env";

export const dynamic = "force-dynamic";
/** Siap melayani hanya bila skema lengkap, rahasia terisi, dan akun runtime tidak dapat melewati RLS. */
export async function GET() {
  const checks: Record<string, boolean> = { database: false, runtimeRole: false, migrations: false, reference: false, secrets: false };
  try {
    for (const name of ["AUTH_SECRET", "TOTP_ENCRYPTION_KEY", "AUTH_RATE_LIMIT_SECRET", "CRON_SECRET"]) secret(name);
    env.appUrl();
    checks.secrets = true;
    await asSystem(async (db) => {
      checks.database = true;
      const { rows } = await db.execute<{ safe: boolean; n: number; roles: number }>(sql`select (select not rolsuper and not rolbypassrls from pg_roles where rolname = current_user) and not exists (select 1 from pg_tables where schemaname = 'public' and tableowner = current_user) as safe, (select count(*)::int from schema_migrations) n, (select count(*)::int from roles) roles`);
      checks.runtimeRole = rows[0]!.safe; checks.migrations = rows[0]!.n >= 2; checks.reference = rows[0]!.roles >= 15;
    });
  } catch (e) { console.error(JSON.stringify({ level: "error", at: new Date().toISOString(), event: "readiness", message: (e as Error).message })); }
  const ready = Object.values(checks).every(Boolean);
  return Response.json({ status: ready ? "ready" : "not_ready", checks }, { status: ready ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
