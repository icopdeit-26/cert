// Membuat akun Super Administrator pertama. Kata sandi dibuat sendiri oleh pemilik akun lewat tautan sekali pakai.
import { sql } from "drizzle-orm";
import { asSystem, closeDb } from "@/db/client";
import { userRoles, users } from "@/db/schema";
import { sendAccountEmail } from "@/lib/account";
import { audit, SYSTEM } from "@/lib/audit";
import { env } from "@/lib/env";

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase(), name = process.env.ADMIN_NAME?.trim();
  if (!email || !name) throw new Error("Isi ADMIN_EMAIL dan ADMIN_NAME.");
  const token = await asSystem(async (db) => {
    const [existing] = await db.select({ id: users.id }).from(users).where(sql`lower(${users.email}) = ${email}`);
    if (existing) throw new Error("Akun dengan email itu sudah ada.");
    const [user] = await db.insert(users).values({ email, name, status: "invited" }).returning();
    await db.insert(userRoles).values({ userId: user!.id, roleCode: "super_admin" });
    await audit(db, SYSTEM, "account.provision_admin", "users", user!.id);
    return sendAccountEmail(db, user!, "set_password");
  });
  console.log(`Buka tautan ini dalam 72 jam untuk membuat kata sandi:\n${env.appUrl()}/atur-sandi/${token}`);
}
main().catch((e: Error) => { console.error(e.message); process.exitCode = 1; }).finally(closeDb);
