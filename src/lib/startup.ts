import "server-only";
import { and, eq, isNull, sql } from "drizzle-orm";
import { asSystem, type Db } from "@/db/client";
import { authTokens, roles, userRoles, users } from "@/db/schema";
import { sendAccountEmail } from "./account";
import { audit, SYSTEM } from "./audit";
import { UserError } from "./errors";
import { runJobs } from "./jobs";
import { ROLES } from "./rbac";
import { seedReference } from "./reference-data";

const log = (event: string, message: string) => console.error(JSON.stringify({ level: "error", at: new Date().toISOString(), event, message }));

export async function provisionAdmin(db: Db, email: string, name: string) {
  const [existing] = await db.select({ id: users.id }).from(users).where(sql`lower(${users.email}) = ${email}`);
  if (existing) throw new UserError("Akun dengan email itu sudah ada.");
  const [user] = await db.insert(users).values({ email, name, status: "invited" }).returning();
  await db.insert(userRoles).values({ userId: user!.id, roleCode: "super_admin" });
  await audit(db, SYSTEM, "account.provision_admin", "users", user!.id);
  return sendAccountEmail(db, user!, "set_password");
}

/** Undangan pertama dari ADMIN_EMAIL. Berhenti berlaku begitu ada Super Administrator yang aktif. */
async function firstAdmin(db: Db, email: string, name: string) {
  const admins = await db.select({ id: users.id, email: users.email, status: users.status }).from(users)
    .innerJoin(userRoles, eq(userRoles.userId, users.id)).where(and(eq(userRoles.roleCode, "super_admin"), isNull(users.deletedAt)));
  if (admins.some((a) => a.status !== "invited" || a.email.toLowerCase() === email)) return false;
  // Undangan ke alamat yang ternyata salah ketik tidak boleh tetap dapat dipakai.
  for (const stale of admins) {
    await db.update(authTokens).set({ usedAt: new Date() }).where(and(eq(authTokens.userId, stale.id), isNull(authTokens.usedAt)));
    await db.update(users).set({ status: "disabled" }).where(eq(users.id, stale.id));
    await audit(db, SYSTEM, "account.invite_withdrawn", "users", stale.id);
  }
  await provisionAdmin(db, email, name);
  return true;
}

/** Aman dijalankan bersamaan oleh beberapa proses dan diulang setiap aplikasi menyala. */
export async function prepare(env: Record<string, string | undefined> = process.env) {
  const email = env.ADMIN_EMAIL?.trim().toLowerCase(), name = env.ADMIN_NAME?.trim();
  return asSystem(async (db) => {
    await db.execute(sql`select pg_advisory_xact_lock(720261227)`);
    const seeded = (await db.select({ code: roles.code }).from(roles)).length < Object.keys(ROLES).length;
    if (seeded) await seedReference(db);
    return { seeded, invited: email && name ? await firstAdmin(db, email, name) : false };
  });
}

let timer: ReturnType<typeof setTimeout> | undefined;
/** Mengerjakan antrean sesaat setelah pekerjaan masuk, sehingga cron cukup menjadi cadangan. */
function kick() {
  timer ??= setTimeout(() => {
    timer = undefined;
    runJobs().catch((e: Error) => log("jobs", e.message));
  }, 1500);
}
export async function start() {
  (globalThis as { rticertKick?: () => void }).rticertKick = kick;
  try {
    const done = await prepare();
    if (done.invited) kick();
  } catch (e) { log("startup", (e as Error).message); }
}
