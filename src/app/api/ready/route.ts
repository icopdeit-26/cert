import { sql } from "drizzle-orm";
import { asSystem } from "@/db/client";
import { configProblems } from "@/lib/setup";

export const dynamic = "force-dynamic";
/** Siap melayani hanya bila skema lengkap, rahasia terisi, dan akun runtime tidak dapat melewati RLS. */
export async function GET() {
  const checks: Record<string, boolean> = { database: false, runtimeRole: false, migrations: false, reference: false, secrets: false };
  const missing = configProblems();
  checks.secrets = missing.length === 0;
  if (checks.secrets) try {
    await asSystem(async (db) => {
      checks.database = true;
      const { rows } = await db.execute<{ safe: boolean; n: number; roles: number }>(sql`select (select not rolsuper and not rolbypassrls from pg_roles where rolname = current_user) and not exists (select 1 from pg_tables where schemaname = 'public' and tableowner = current_user) as safe, (select count(*)::int from schema_migrations) n, (select count(*)::int from roles) roles`);
      checks.runtimeRole = rows[0]!.safe; checks.migrations = rows[0]!.n >= 2; checks.reference = rows[0]!.roles >= 15;
    });
  } catch (e) { console.error(JSON.stringify({ level: "error", at: new Date().toISOString(), event: "readiness", message: (e as Error).message })); }
  const ready = Object.values(checks).every(Boolean);
  return Response.json({ status: ready ? "ready" : "not_ready", checks, ...(missing.length ? { missing } : {}) }, { status: ready ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
