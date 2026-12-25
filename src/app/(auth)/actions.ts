"use server";
import { and, eq, isNull, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { asSystem } from "@/db/client";
import { participantConsents, participants, sessions, userRoles, users } from "@/db/schema";
import { checkPassword, issueRecoveryCodes, needsMfa, passwordProblem, consumeToken, sendAccountEmail, setPassword, useRecoveryCode, verifyTotp } from "@/lib/account";
import { attempt, str, type FormState } from "@/lib/action";
import { audit, securityEvent } from "@/lib/audit";
import { endSession, homeFor, loadAccess, readSession, startSession } from "@/lib/auth";
import { hashPassword } from "@/lib/crypto";
import { UserError } from "@/lib/errors";
import { nextNumber } from "@/lib/numbering";
import { clientIpHash, limitOrThrow } from "@/lib/rate-limit";
import { POLICY_VERSION } from "@/lib/settings";

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const email = str(form, "email").toLowerCase();
    const ip = await clientIpHash();
    await limitOrThrow("login-ip", ip, 40, 900);
    await limitOrThrow("login", `${ip}:${email}`, 10, 900);
    const user = await checkPassword(email, String(form.get("password") ?? ""), ip);
    if (!user) throw new UserError("Email atau kata sandi tidak cocok.");
    const next = await asSystem(async (db) => {
      const access = await loadAccess(db, user.id);
      const scope = access.roles[0]?.scope;
      if (!scope) throw new UserError("Akun ini belum memiliki peran. Hubungi administrator.");
      const stage = user.mfaEnabledAt ? "mfa" : needsMfa(scope) ? "enroll" : "full";
      await startSession(db, user.id, stage);
      if (stage !== "full") return "/masuk/mfa";
      await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));
      return homeFor(scope);
    });
    redirect(next);
  });
}
export async function submitMfa(_: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const current = await readSession();
    if (!current || current.session.stage === "full") redirect("/masuk");
    const { user, session } = current;
    await limitOrThrow("mfa", user.id, 8, 600);
    const code = str(form, "code").replace(/\s/g, "");
    const enrolling = session.stage === "enroll";
    const codes = await asSystem(async (db) => {
      const valid = (await verifyTotp(db, user.id, code)) || (!enrolling && (await useRecoveryCode(db, user.id, code)));
      if (!valid) {
        await securityEvent(db, "mfa_failed", "info", { userId: user.id });
        return null;
      }
      await db.update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.id, session.id));
      await startSession(db, user.id, "full");
      await db.update(users).set({ lastLoginAt: new Date(), ...(enrolling ? { mfaEnabledAt: new Date() } : {}) }).where(eq(users.id, user.id));
      if (!enrolling) return [];
      await audit(db, { userId: user.id, name: user.name }, "account.mfa_enabled", "users", user.id);
      return issueRecoveryCodes(db, user.id);
    });
    if (codes === null) throw new UserError("Kode tidak cocok atau sudah dipakai. Tunggu kode berikutnya di aplikasi autentikator.");
    if (codes.length === 0) {
      const access = await asSystem((db) => loadAccess(db, user.id));
      redirect(homeFor(access.roles[0]!.scope));
    }
    return { ok: "Autentikasi dua langkah aktif. Simpan kode pemulihan ini sekarang karena tidak akan ditampilkan lagi.", detail: codes };
  });
}
export async function signOut() {
  await endSession();
  redirect("/masuk");
}
export async function requestReset(_: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const email = str(form, "email").toLowerCase();
    await limitOrThrow("reset", await clientIpHash(), 6, 3600);
    await asSystem(async (db) => {
      const [user] = await db.select().from(users).where(and(sql`lower(${users.email}) = ${email}`, isNull(users.deletedAt)));
      if (user && user.status === "active") await sendAccountEmail(db, user, "reset_password");
      if (user && user.status === "invited") await sendAccountEmail(db, user, user.passwordHash ? "verify_email" : "set_password");
    });
    return { ok: "Bila email itu terdaftar, tautan pengaturan ulang akan dikirim dan berlaku 1 jam." };
  });
}
export async function choosePassword(token: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    await limitOrThrow("set-password", await clientIpHash(), 20, 3600);
    const password = String(form.get("password") ?? "");
    if (password !== String(form.get("confirm") ?? "")) throw new UserError("Kedua kata sandi tidak sama.");
    await setPassword(token, password);
    return { ok: "Kata sandi tersimpan. Silakan masuk." };
  });
}
const signUpSchema = z.object({
  name: z.string().min(3, "Nama lengkap minimal 3 huruf.").max(120), email: z.email("Alamat email tidak valid.").max(160),
  phone: z.string().regex(/^[0-9+() -]{8,20}$/, "Nomor telepon tidak valid."), institution: z.string().max(160),
});
export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    await limitOrThrow("signup", await clientIpHash(), 8, 3600);
    const parsed = signUpSchema.safeParse({ name: str(form, "name"), email: str(form, "email").toLowerCase(), phone: str(form, "phone"), institution: str(form, "institution") });
    if (!parsed.success) throw new UserError(parsed.error.issues[0]!.message);
    if (form.get("consent") !== "on") throw new UserError("Persetujuan pemrosesan data diperlukan untuk mendaftar pelatihan.");
    const password = String(form.get("password") ?? "");
    const problem = passwordProblem(password, parsed.data.email);
    if (problem) throw new UserError(problem);
    const passwordHash = await hashPassword(password);
    await asSystem(async (db) => {
      const [existing] = await db.select({ id: users.id }).from(users).where(sql`lower(${users.email}) = ${parsed.data.email}`);
      if (existing) return;
      let [person] = await db.select().from(participants).where(and(sql`lower(${participants.email}) = ${parsed.data.email}`, isNull(participants.deletedAt)));
      if (!person) [person] = await db.insert(participants).values({ participantNo: await nextNumber(db, "participant"), fullName: parsed.data.name, email: parsed.data.email, phone: parsed.data.phone, institution: parsed.data.institution || null, source: "self" }).returning();
      const [user] = await db.insert(users).values({ email: parsed.data.email, name: person!.fullName, passwordHash, status: "invited", participantId: person!.id }).returning();
      await db.insert(userRoles).values({ userId: user!.id, roleCode: "participant" });
      await db.insert(participantConsents).values({ participantId: person!.id, purpose: "training_administration", policyVersion: POLICY_VERSION, granted: true, channel: "signup" });
      await sendAccountEmail(db, user!, "verify_email");
      await audit(db, { userId: user!.id, name: user!.name }, "account.signup", "participants", person!.id);
    });
    return { ok: "Periksa kotak masuk email Anda dan buka tautan verifikasi untuk mengaktifkan akun." };
  });
}
export async function confirmEmail(token: string): Promise<FormState> {
  return attempt(async () => {
    await limitOrThrow("confirm-email", await clientIpHash(), 20, 3600);
    await asSystem(async (db) => {
      const user = await consumeToken(db, token, ["verify_email"]);
      if (!user) throw new UserError("Tautan verifikasi tidak berlaku atau sudah kedaluwarsa.");
      await db.update(users).set({ status: "active", emailVerifiedAt: new Date() }).where(eq(users.id, user.id));
      await audit(db, { userId: user.id, name: user.name }, "account.email_verified", "users", user.id);
    });
    return { ok: "Email terverifikasi. Silakan masuk." };
  });
}
