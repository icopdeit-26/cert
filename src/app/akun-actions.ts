"use server";
import { and, eq, isNull, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { asSystem } from "@/db/client";
import { recoveryCodes, sessions, users } from "@/db/schema";
import { issueRecoveryCodes, needsMfa, passwordProblem, verifyTotp } from "@/lib/account";
import { attempt, str, type FormState } from "@/lib/action";
import { audit } from "@/lib/audit";
import { requireActor } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/crypto";
import { UserError } from "@/lib/errors";
import { limitOrThrow } from "@/lib/rate-limit";

export async function changePassword(_: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await requireActor();
    await limitOrThrow("change-password", actor.userId, 6, 3600);
    const next = String(form.get("password") ?? ""), problem = passwordProblem(next, actor.email);
    if (problem) throw new UserError(problem);
    await asSystem(async (db) => {
      const [u] = await db.select().from(users).where(eq(users.id, actor.userId));
      if (!(await verifyPassword(String(form.get("current") ?? ""), u!.passwordHash))) throw new UserError("Kata sandi saat ini tidak cocok.");
      await db.update(users).set({ passwordHash: await hashPassword(next) }).where(eq(users.id, actor.userId));
      await db.update(sessions).set({ revokedAt: new Date() }).where(and(eq(sessions.userId, actor.userId), ne(sessions.id, actor.sessionId), isNull(sessions.revokedAt)));
      await audit(db, actor, "account.password_change", "users", actor.userId);
    });
    return { ok: "Kata sandi diganti. Sesi di perangkat lain sudah diakhiri." };
  });
}
export async function confirmMfa(_: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await requireActor();
    await limitOrThrow("mfa", actor.userId, 8, 600);
    const codes = await asSystem(async (db) => {
      if (!(await verifyTotp(db, actor.userId, str(form, "code").replace(/\s/g, "")))) return null;
      await db.update(users).set({ mfaEnabledAt: new Date() }).where(eq(users.id, actor.userId));
      await audit(db, actor, "account.mfa_enabled", "users", actor.userId);
      return issueRecoveryCodes(db, actor.userId);
    });
    if (!codes) throw new UserError("Kode tidak cocok atau sudah dipakai. Tunggu kode berikutnya.");
    return { ok: "Verifikasi dua langkah aktif. Simpan kode pemulihan ini:", detail: codes };
  });
}
export async function renewCodes(_: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await requireActor();
    await limitOrThrow("mfa", actor.userId, 8, 600);
    const codes = await asSystem(async (db) => ((await verifyTotp(db, actor.userId, str(form, "code").replace(/\s/g, ""))) ? issueRecoveryCodes(db, actor.userId) : null));
    if (!codes) throw new UserError("Kode tidak cocok atau sudah dipakai. Tunggu kode berikutnya.");
    return { ok: "Kode pemulihan lama tidak berlaku lagi. Simpan yang baru:", detail: codes };
  });
}
export async function disableMfa(_: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await requireActor();
    if (needsMfa(actor.scope)) throw new UserError("Peran Anda mewajibkan verifikasi dua langkah.");
    await limitOrThrow("mfa", actor.userId, 8, 600);
    const done = await asSystem(async (db) => {
      if (!(await verifyTotp(db, actor.userId, str(form, "code").replace(/\s/g, "")))) return false;
      await db.update(users).set({ mfaEnabledAt: null, totpSecret: null, totpLastStep: null }).where(eq(users.id, actor.userId));
      await db.delete(recoveryCodes).where(eq(recoveryCodes.userId, actor.userId));
      await audit(db, actor, "account.mfa_disabled", "users", actor.userId);
      return true;
    });
    if (!done) throw new UserError("Kode tidak cocok atau sudah dipakai.");
    revalidatePath("/", "layout");
    return { ok: "Verifikasi dua langkah dimatikan." };
  });
}
export async function endOtherSessions(): Promise<FormState> {
  return attempt(async () => {
    const actor = await requireActor();
    const n = await asSystem((db) => db.update(sessions).set({ revokedAt: new Date() }).where(and(eq(sessions.userId, actor.userId), ne(sessions.id, actor.sessionId), isNull(sessions.revokedAt))).returning({ id: sessions.id }));
    revalidatePath("/", "layout");
    return { ok: `${n.length} sesi lain diakhiri.` };
  });
}
