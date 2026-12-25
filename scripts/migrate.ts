import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/** Tabel yang tidak boleh diubah atau dihapus oleh peran aplikasi, selain dijaga trigger. */
const APPEND_ONLY = ["certificate_documents", "certificate_events", "certification_approvals", "enrollment_approvals", "certificate_revocations", "participant_consents"];

export async function migrate(connectionString: string, appRole: string) {
  if (!/^[a-z_][a-z0-9_]*$/.test(appRole)) throw new Error("APP_DB_ROLE tidak valid.");
  const db = new Client({ connectionString });
  await db.connect();
  try {
    const role = (await db.query("SELECT rolsuper, rolbypassrls, rolname = current_user AS is_owner FROM pg_roles WHERE rolname = $1", [appRole])).rows[0];
    if (!role) throw new Error(`Peran aplikasi ${appRole} belum dibuat. Lihat docs/deployment.md.`);
    if (role.rolsuper || role.rolbypassrls) throw new Error(`Peran ${appRole} dapat melewati Row Level Security.`);
    if (role.is_owner) throw new Error("Peran aplikasi harus berbeda dari pemilik skema.");
    await db.query("SELECT pg_advisory_lock(720261226)");
    await db.query("CREATE TABLE IF NOT EXISTS schema_migrations(name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())");
    const dir = path.join(process.cwd(), "drizzle");
    const applied: string[] = [];
    for (const name of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
      const body = readFileSync(path.join(dir, name), "utf8");
      const checksum = createHash("sha256").update(body).digest("hex");
      const row = (await db.query("SELECT checksum FROM schema_migrations WHERE name = $1", [name])).rows[0];
      if (row) {
        if (row.checksum !== checksum) throw new Error(`Migrasi ${name} berubah setelah diterapkan.`);
        continue;
      }
      await db.query("BEGIN");
      try {
        await db.query(body);
        await db.query("INSERT INTO schema_migrations(name, checksum) VALUES ($1, $2)", [name, checksum]);
        await db.query("COMMIT");
        applied.push(name);
      } catch (error) {
        await db.query("ROLLBACK");
        throw error;
      }
    }
    await db.query(`GRANT USAGE ON SCHEMA public TO ${appRole};
      GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${appRole};
      GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO ${appRole};
      REVOKE ALL ON schema_migrations FROM ${appRole}; GRANT SELECT ON schema_migrations TO ${appRole};
      REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON audit_logs FROM ${appRole};
      REVOKE DELETE, TRUNCATE ON certificates, certification_applications, import_jobs FROM ${appRole};
      REVOKE UPDATE, DELETE, TRUNCATE ON ${APPEND_ONLY.join(", ")} FROM ${appRole};`);
    return applied;
  } finally {
    await db.end();
  }
}

if (process.argv[1]?.endsWith("migrate.ts")) {
  const url = process.env.DIRECT_URL;
  if (!url) throw new Error("DIRECT_URL (akun pemilik skema) wajib diisi.");
  migrate(url, process.env.APP_DB_ROLE ?? "rticert_app").then((a) => console.log(a.length ? `Diterapkan: ${a.join(", ")}` : "Skema sudah mutakhir."));
}
