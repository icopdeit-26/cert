import "server-only";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { Secret, TOTP } from "otpauth";
import { asSystem, type Db } from "@/db/client";
import { authTokens, recoveryCodes, sessions, users } from "@/db/schema";
import { audit, securityEvent } from "./audit";
import { decrypt, encrypt, hashPassword, randomToken, sessionHash, verifyPassword } from "./crypto";
import { env } from "./env";
import { UserError } from "./errors";
import { queueEmail } from "./notify";
import type { Scope } from "./rbac";

const WEAK = ["password", "rahasia", "sandi12345", "qwerty", "123456", "admin", "rtiinstitute", "rticert"];
export function passwordProblem(password: string, email: string): string | null {
  if (password.length < 12) return "Kata sandi minimal 12 karakter.";
  if (password.length > 128) return "Kata sandi maksimal 128 karakter.";
  const lower = password.toLowerCase(), local = email.split("@")[0]!.toLowerCase();
  if (WEAK.some((w) => lower.startsWith(w)) || (local.length >= 4 && lower.includes(local))) return "Kata sandi terlalu mudah ditebak. Pakai rangkaian kata yang tidak terkait email Anda.";
  if (new Set(password).size < 6) return "Kata sandi terlalu berulang.";
  return null;
}
export const needsMfa = (scope: Scope) => scope !== "participant";

export async function checkPassword(email: string, password: string, ipHash: string) {
  return asSystem(async (db) => {
    const [user] = await db.select().from(users).where(and(sql`lower(${users.email}) = ${email.toLowerCase()}`, isNull(users.deletedAt)));
    const locked = user?.lockedUntil && user.lockedUntil > new Date();
    const valid = await verifyPassword(password, user?.passwordHash ?? null);
    if (!user || locked || !valid || user.status !== "active") {
      if (user && !locked && !valid) {
        const failed = user.failedLogins + 1;
        await db.update(users).set({ failedLogins: failed >= 8 ? 0 : failed, lockedUntil: failed >= 8 ? new Date(Date.now() + 15 * 60_000) : null }).where(eq(users.id, user.id));
        if (failed >= 8) await securityEvent(db, "account_locked", "warning", { userId: user.id, ipHash });
      }
      await securityEvent(db, "login_failed", "info", { userId: user?.id, ipHash });
      return null;
    }
    if (user.failedLogins) await db.update(users).set({ failedLogins: 0, lockedUntil: null }).where(eq(users.id, user.id));
    return user;
  });
}

const totp = (secret: string, email: string) => new TOTP({ issuer: "RTI CERT", label: email, secret: Secret.fromBase32(secret), digits: 6, period: 30 });
export async function beginEnrollment(user: { id: string; email: string; totpSecret: string | null }) {
  let base32 = user.totpSecret ? decrypt(user.totpSecret) : null;
  if (!base32) {
    base32 = new Secret({ size: 20 }).base32;
    await asSystem((db) => db.update(users).set({ totpSecret: encrypt(base32!) }).where(and(eq(users.id, user.id), isNull(users.mfaEnabledAt))));
  }
  return { base32, uri: totp(base32, user.email).toString() };
}
/** Satu kode hanya berlaku sekali: langkah waktu yang sudah dipakai ditolak. */
export async function verifyTotp(db: Db, userId: string, code: string): Promise<boolean> {
  const [user] = await db.select().from(users).where(eq(users.id, userId)).for("update");
  if (!user?.totpSecret || !/^\d{6}$/.test(code)) return false;
  const delta = totp(decrypt(user.totpSecret), user.email).validate({ token: code, window: 1 });
  if (delta === null) return false;
  const step = Math.floor(Date.now() / 30_000) + delta;
  if (user.totpLastStep !== null && step <= user.totpLastStep) return false;
  await db.update(users).set({ totpLastStep: step }).where(eq(users.id, userId));
  return true;
}
export async function useRecoveryCode(db: Db, userId: string, code: string): Promise<boolean> {
  const used = await db.update(recoveryCodes).set({ usedAt: new Date() })
    .where(and(eq(recoveryCodes.userId, userId), eq(recoveryCodes.codeHash, sessionHash(code.replace(/[^a-z0-9]/gi, "").toLowerCase())), isNull(recoveryCodes.usedAt))).returning({ id: recoveryCodes.id });
  if (used.length) await securityEvent(db, "recovery_code_used", "warning", { userId });
  return used.length > 0;
}
export async function issueRecoveryCodes(db: Db, userId: string): Promise<string[]> {
  await db.delete(recoveryCodes).where(eq(recoveryCodes.userId, userId));
  const codes = Array.from({ length: 10 }, () => randomToken(12).replace(/[^a-z0-9]/gi, "").toLowerCase().padEnd(10, "x").slice(0, 10));
  await db.insert(recoveryCodes).values(codes.map((c) => ({ userId, codeHash: sessionHash(c) })));
  return codes.map((c) => `${c.slice(0, 5)}-${c.slice(5)}`);
}

const TOKEN_HOURS = { set_password: 72, reset_password: 1, verify_email: 48 } as const;
type Purpose = keyof typeof TOKEN_HOURS;
export async function sendAccountEmail(db: Db, user: { id: string; email: string; name: string; participantId: string | null }, purpose: Purpose) {
  const token = randomToken();
  await db.update(authTokens).set({ usedAt: new Date() }).where(and(eq(authTokens.userId, user.id), eq(authTokens.purpose, purpose), isNull(authTokens.usedAt)));
  await db.insert(authTokens).values({ userId: user.id, purpose, tokenHash: sessionHash(token), expiresAt: new Date(Date.now() + TOKEN_HOURS[purpose] * 3_600_000) });
  const link = `${env.appUrl()}/${purpose === "verify_email" ? "verifikasi-email" : "atur-sandi"}/${token}`;
  await queueEmail(db, { template: `account.${purpose}`, to: user.email, participantId: user.participantId, key: `account:${purpose}:${sessionHash(token)}`, vars: { nama: user.name, tautan: link, jam: String(TOKEN_HOURS[purpose]) } });
  return token;
}
export async function consumeToken(db: Db, token: string, purposes: Purpose[]) {
  const [row] = await db.select({ token: authTokens, user: users }).from(authTokens).innerJoin(users, eq(users.id, authTokens.userId))
    .where(and(eq(authTokens.tokenHash, sessionHash(token)), isNull(authTokens.usedAt), gt(authTokens.expiresAt, new Date()))).for("update");
  if (!row || !purposes.includes(row.token.purpose as Purpose)) return null;
  await db.update(authTokens).set({ usedAt: new Date() }).where(eq(authTokens.id, row.token.id));
  return row.user;
}
export async function setPassword(token: string, password: string) {
  await asSystem(async (db) => {
    const user = await consumeToken(db, token, ["set_password", "reset_password"]);
    if (!user) throw new UserError("Tautan tidak berlaku atau sudah kedaluwarsa. Minta tautan baru.");
    const problem = passwordProblem(password, user.email);
    if (problem) throw new UserError(problem);
    await db.update(users).set({ passwordHash: await hashPassword(password), status: user.status === "invited" ? "active" : user.status, emailVerifiedAt: user.emailVerifiedAt ?? new Date(), failedLogins: 0, lockedUntil: null }).where(eq(users.id, user.id));
    await db.update(sessions).set({ revokedAt: new Date() }).where(and(eq(sessions.userId, user.id), isNull(sessions.revokedAt)));
    await audit(db, { userId: user.id, name: user.name }, "account.password_set", "users", user.id);
  });
}
