"use server";
import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { asSystem } from "@/db/client";
import { recoveryCodes, sessions, userRoles, users } from "@/db/schema";
import { sendAccountEmail } from "@/lib/account";
import { attempt, str, type FormState } from "@/lib/action";
import { audit, securityEvent } from "@/lib/audit";
import { requirePerm } from "@/lib/auth";
import { UserError } from "@/lib/errors";
import { roleProblem, ROLES, type RoleCode } from "@/lib/rbac";

function read(form: FormData) {
  const roles = form.getAll("roles").map(String).filter((r): r is RoleCode => Object.hasOwn(ROLES, r));
  const problem = roleProblem(roles);
  if (problem) throw new UserError(problem);
  if (roles.includes("participant")) throw new UserError("Akun peserta dibuat melalui undangan pada halaman peserta.");
  const link = (n: string) => (/^[0-9a-f-]{36}$/i.test(str(form, n)) ? str(form, n) : null);
  const scope = ROLES[roles[0]!].scope, clientId = link("clientId"), instructorId = link("instructorId"), assessorId = link("assessorId");
  if (scope === "corporate" && !clientId) throw new UserError("Pilih perusahaan untuk administrator korporasi.");
  if ((roles.includes("instructor") || roles.includes("facilitator")) && !instructorId) throw new UserError("Hubungkan akun ini dengan data instruktur atau fasilitator.");
  if (roles.includes("assessor") && !assessorId) throw new UserError("Hubungkan akun ini dengan data asesor.");
  return { roles, clientId: scope === "corporate" ? clientId : null, instructorId: scope === "delivery" ? instructorId : null, assessorId: scope === "delivery" ? assessorId : null };
}
export async function createUser(_: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await requirePerm("users.write"), { roles, ...links } = read(form);
    const email = str(form, "email").toLowerCase(), name = str(form, "name");
    if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) || name.length < 3) throw new UserError("Isi nama dan email yang valid.");
    const id = await asSystem(async (db) => {
      const [u] = await db.insert(users).values({ email, name, status: "invited", ...links, createdBy: actor.userId }).returning();
      await db.insert(userRoles).values(roles.map((roleCode) => ({ userId: u!.id, roleCode, assignedBy: actor.userId })));
      await sendAccountEmail(db, u!, "set_password");
      await audit(db, actor, "user.create", "users", u!.id, { roles });
      return u!.id;
    });
    redirect(`/app/pengguna/${id}`);
  });
}
export async function updateUser(id: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await requirePerm("users.write");
    if (id === actor.userId) throw new UserError("Peran akun sendiri tidak dapat diubah. Minta Super Administrator lain.");
    const { roles, ...links } = read(form);
    await asSystem(async (db) => {
      const [u] = await db.select().from(users).where(eq(users.id, id)).for("update");
      if (!u || u.participantId) throw new UserError("Pengguna tidak ditemukan.");
      const before = (await db.select().from(userRoles).where(eq(userRoles.userId, id))).map((r) => r.roleCode);
      await db.update(users).set({ ...links, updatedAt: new Date() }).where(eq(users.id, id));
      await db.delete(userRoles).where(eq(userRoles.userId, id));
      await db.insert(userRoles).values(roles.map((roleCode) => ({ userId: id, roleCode, assignedBy: actor.userId })));
      // Sesi lama dicabut agar perubahan hak langsung berlaku di semua perangkat.
      await db.update(sessions).set({ revokedAt: new Date() }).where(and(eq(sessions.userId, id), isNull(sessions.revokedAt)));
      await audit(db, actor, "user.roles", "users", id, { before, after: roles });
      await securityEvent(db, "roles_changed", "warning", { userId: id });
    });
    revalidatePath("/app/pengguna", "layout");
    return { ok: "Peran diperbarui. Pengguna perlu masuk kembali." };
  });
}
export async function userAction(id: string, act: "disable" | "enable" | "invite" | "reset_mfa"): Promise<FormState> {
  return attempt(async () => {
    const actor = await requirePerm("users.write");
    if (id === actor.userId) throw new UserError("Tindakan ini tidak dapat dilakukan pada akun sendiri.");
    await asSystem(async (db) => {
      const [u] = await db.select().from(users).where(eq(users.id, id)).for("update");
      if (!u) throw new UserError("Pengguna tidak ditemukan.");
      if (act === "invite") { if (u.status !== "invited") throw new UserError("Akun sudah aktif."); await sendAccountEmail(db, u, "set_password"); }
      else {
        if (act === "disable") await db.update(users).set({ status: "disabled" }).where(eq(users.id, id));
        if (act === "enable") await db.update(users).set({ status: u.passwordHash ? "active" : "invited" }).where(eq(users.id, id));
        if (act === "reset_mfa") { await db.update(users).set({ totpSecret: null, mfaEnabledAt: null, totpLastStep: null }).where(eq(users.id, id)); await db.delete(recoveryCodes).where(eq(recoveryCodes.userId, id)); }
        await db.update(sessions).set({ revokedAt: new Date() }).where(and(eq(sessions.userId, id), isNull(sessions.revokedAt)));
      }
      await audit(db, actor, `user.${act}`, "users", id);
      await securityEvent(db, `user_${act}`, "warning", { userId: id });
    });
    revalidatePath("/app/pengguna", "layout");
    return { ok: "Akun diperbarui." };
  });
}
