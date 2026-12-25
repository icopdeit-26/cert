import { Client } from "pg";
import { closeDb } from "@/db/client";

/** Mengosongkan data antarberkas uji. Pemicu dilewati hanya oleh superuser pada database uji. */
export async function resetDatabase() {
  await closeDb();
  const base = process.env.TEST_PG_URL ?? "postgresql://postgres@127.0.0.1:5433";
  const db = new Client({ connectionString: `${base}/rticert_test` });
  await db.connect();
  const { rows } = await db.query("select string_agg(format('%I', tablename), ', ') t from pg_tables where schemaname = 'public' and tablename <> 'schema_migrations'");
  await db.query(`TRUNCATE ${rows[0].t} CASCADE`);
  await db.end();
}
