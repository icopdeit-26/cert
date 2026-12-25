import { and, eq, sql } from "drizzle-orm";
import { TOTP, Secret } from "otpauth";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asPublic, asSystem, closeDb, secureUrl, withDb, type DbIdentity } from "@/db/client";
import * as s from "@/db/schema";
import { checkPassword, consumeToken, issueRecoveryCodes, passwordProblem, sendAccountEmail, useRecoveryCode, verifyTotp } from "@/lib/account";
import { decide, issueCertificate, submitBatch } from "@/lib/certification";
import { decrypt, encrypt, hashPassword, verifyPassword } from "@/lib/crypto";
import { CONFLICTING_ROLES, roleProblem, ROLES, type RoleCode } from "@/lib/rbac";
import { configProblems } from "@/lib/setup";
import { prepare } from "@/lib/startup";
import { closeBatch, recordAttendance, saveResults, validateAttendance } from "@/lib/training";
import { findToken, lookup, maskName } from "@/lib/verify";
import { seedSynthetic, SYNTHETIC_PASSWORD, type Synthetic } from "../scripts/synthetic";
import { resetDatabase } from "./reset";

let x: Synthetic;
const who = (k: string) => x.people[k]!;
const staff = (k: string): DbIdentity => ({ scope: "staff", userId: who(k).userId });
const corp = (k: "A" | "B"): DbIdentity => ({ scope: "corporate", userId: who(`korporat-${k.toLowerCase()}`).userId, clientId: k === "A" ? x.clientA.id : x.clientB.id });
const participant = (n: number): DbIdentity => ({ scope: "participant", userId: who(`peserta${n}`).userId, participantId: x.persons[n - 1]!.id });
const failure = async (p: Promise<unknown>) => { try { await p; } catch (e) { let m = "", c = e as Error | undefined; while (c) { m += ` ${c.message}`; c = c.cause as Error | undefined; } return m; } throw new Error("Seharusnya gagal."); };
beforeAll(async () => {
  await resetDatabase();
  x = await seedSynthetic();
  const run = <T>(k: string, f: Parameters<typeof withDb<T>>[1]) => withDb<T>(staff(k), f);
  for (const session of x.sessions) { await run("maker", (db) => recordAttendance(db, who("maker"), session.id, Object.fromEntries(x.enrolled.map((id) => [id, "present"] as const)))); await run("maker", (db) => validateAttendance(db, who("maker"), session.id, true)); }
  await run("maker", (db) => saveResults(db, who("maker"), x.done.id, "final", Object.fromEntries(x.enrolled.map((id) => [id, 90]))));
  await run("maker", (db) => closeBatch(db, who("maker"), x.done.id, "Pelatihan berjalan sesuai agenda."));
  await run("maker", (db) => submitBatch(db, who("maker"), x.done.id, x.enrolled));
  const ids = (await asSystem((db) => db.select({ id: s.certificationApplications.id }).from(s.certificationApplications))).map((a) => a.id);
  await run("checker", (db) => decide(db, who("checker"), ids, "check", true, null)); await run("approver", (db) => decide(db, who("approver"), ids, "approve", true, null));
  for (const id of ids) await issueCertificate(id, who("checker"));
});
afterAll(closeDb);

describe("isolasi data antarperusahaan (RLS)", () => {
  it("setiap perusahaan hanya melihat pegawai, pendaftaran, nilai, dan sertifikatnya", async () => {
    for (const k of ["A", "B"] as const) {
      const own = k === "A" ? x.clientA.id : x.clientB.id;
      await withDb(corp(k), async (db) => {
        const people = await db.select().from(s.participants);
        expect(people).toHaveLength(3); expect(people.every((p) => p.clientId === own)).toBe(true);
        expect((await db.select().from(s.enrollments)).every((e) => e.clientId === own)).toBe(true);
        expect(await db.select().from(s.certificates)).toHaveLength(3); expect(await db.select().from(s.certificateDocuments)).toHaveLength(3);
        expect(await db.select().from(s.assessmentResults)).toHaveLength(3); expect((await db.select().from(s.corporateClients)).map((c) => c.id)).toEqual([own]);
      });
    }
  });
  it("perusahaan tidak dapat menulis data atas nama perusahaan lain", async () => {
    const forged = { participantNo: "PST-X-1", fullName: "Uji Silang", email: "silang@uji.example.invalid", clientId: x.clientB.id };
    expect(await failure(withDb(corp("A"), (db) => db.insert(s.participants).values(forged)))).toMatch(/row-level security/);
    expect(await withDb(corp("A"), (db) => db.update(s.participants).set({ fullName: "Diubah" }).where(eq(s.participants.clientId, x.clientB.id)).returning())).toHaveLength(0);
    expect(await failure(withDb(corp("A"), (db) => db.insert(s.enrollments).values({ registrationNo: "R-X", batchId: x.open.id, participantId: x.persons[0]!.id, clientId: x.clientA.id, status: "confirmed" })))).toMatch(/row-level security/);
  });
  it("tanpa dasar pemrosesan data, nilai dan sertifikat tertutup", async () => {
    await asSystem((db) => db.update(s.corporateClients).set({ dataProcessingBasis: null }).where(eq(s.corporateClients.id, x.clientB.id)));
    await withDb(corp("B"), async (db) => { expect(await db.select().from(s.certificates)).toHaveLength(0); expect(await db.select().from(s.assessmentResults)).toHaveLength(0); expect(await db.select().from(s.participants)).toHaveLength(3); });
    await asSystem((db) => db.update(s.corporateClients).set({ dataProcessingBasis: "Dipulihkan untuk uji" }).where(eq(s.corporateClients.id, x.clientB.id)));
  });
});
describe("isolasi peserta, pengajar, dan publik (RLS)", () => {
  it("peserta hanya melihat datanya sendiri dan tidak dapat mengubah nilai", async () => {
    await withDb(participant(4), async (db) => {
      expect((await db.select().from(s.participants)).map((p) => p.id)).toEqual([x.persons[3]!.id]); expect(await db.select().from(s.certificates)).toHaveLength(1); expect(await db.select().from(s.enrollments)).toHaveLength(1);
      expect(await db.select().from(s.auditLogs)).toHaveLength(0); expect((await db.select().from(s.users)).map((u) => u.id)).toEqual([who("peserta4").userId]); expect(await db.select().from(s.questions)).toHaveLength(0);
      expect(await db.update(s.assessmentResults).set({ score: 100 }).returning()).toHaveLength(0); expect(await db.update(s.enrollments).set({ status: "completed" }).returning()).toHaveLength(0);
    });
    expect(await failure(withDb(participant(4), (db) => db.insert(s.enrollments).values({ registrationNo: "R-Y", batchId: x.open.id, participantId: x.persons[4]!.id })))).toMatch(/row-level security/);
  });
  it("instruktur hanya melihat kelas yang ditugaskan", async () => {
    await withDb({ scope: "delivery", userId: who("instruktur2").userId, instructorId: x.other.id }, async (db) => { expect((await db.select().from(s.trainingBatches)).map((b) => b.id)).toEqual([x.open.id]); expect(await db.select().from(s.assessmentResults)).toHaveLength(0); expect(await db.select().from(s.certificates)).toHaveLength(0); });
    await withDb({ scope: "delivery", userId: who("instruktur").userId, instructorId: x.instructor.id }, async (db) => { expect((await db.select().from(s.trainingBatches))).toHaveLength(2); expect((await db.select().from(s.instructors))).toHaveLength(1); });
  });
  it("publik hanya melihat kelas terbuka dan tidak dapat membaca tabel sertifikat", async () => {
    await asPublic(async (db) => { expect((await db.select().from(s.trainingBatches)).map((b) => b.id)).toEqual([x.open.id]); for (const t of [s.certificates, s.participants, s.users, s.trainingVenues, s.certificateDocuments]) expect(await db.select({ n: sql`1` }).from(t)).toHaveLength(0); });
  });
  it("koneksi tanpa identitas tidak melihat apa pun", async () => {
    const { Client } = await import("pg");
    const raw = new Client({ connectionString: process.env.DATABASE_URL });
    await raw.connect();
    const tables = (await raw.query("select tablename from pg_tables where schemaname = 'public' and tablename <> 'schema_migrations'")).rows as { tablename: string }[];
    expect(tables.length).toBeGreaterThan(70);
    for (const { tablename } of tables) expect((await raw.query(`select 1 from ${tablename} limit 1`)).rowCount, tablename).toBe(0);
    await raw.end();
  });
});
describe("verifikasi publik", () => {
  it("token menampilkan data minimum tanpa kontak", async () => {
    const [c] = await asSystem((db) => db.select().from(s.certificates).limit(1));
    const r = await lookup(c!.verificationToken, "web", "uji");
    expect(r).toMatchObject({ certificateNo: c!.certificateNo, status: "active", recipientName: c!.recipientName });
    expect(Object.keys(r!).sort()).toEqual(["certificateNo", "certificateType", "documentSha256", "historical", "issuedAt", "issuerName", "programTitle", "recipientName", "status", "validUntil"]);
    expect(await lookup("a".repeat(43), "web", "uji")).toBeNull(); expect(await lookup("' or 1=1 --", "web", "uji")).toBeNull();
  });
  it("nomor saja tidak cukup; nama harus cocok", async () => {
    const [c] = await asSystem((db) => db.select().from(s.certificates).limit(1));
    expect(await findToken(c!.certificateNo, "Nama Salah")).toBeNull(); expect(await findToken(c!.certificateNo.toLowerCase(), `  ${c!.recipientName.toUpperCase()} `)).toBe(c!.verificationToken);
    expect(maskName("Adinda Larasati Uji")).toBe("A••••• L••••• U••");
  });
});
describe("autentikasi", () => {
  it("kata sandi, penguncian akun, dan kebijakan", async () => {
    const h = await hashPassword("rangkaian-kata-panjang-9"); expect(await verifyPassword("rangkaian-kata-panjang-9", h)).toBe(true); expect(await verifyPassword("salah", h)).toBe(false); expect(await verifyPassword("apa pun", null)).toBe(false);
    expect(passwordProblem("pendek", "a@b.id")).toMatch(/12/); expect(passwordProblem("passwordpassword", "a@b.id")).toMatch(/mudah/); expect(passwordProblem("rini.wulan-1234567", "rini.wulan@b.id")).toMatch(/mudah/); expect(passwordProblem("kuda-laut-menari-81", "a@b.id")).toBeNull();
    for (let i = 0; i < 8; i++) expect(await checkPassword("eksekutif@uji.example.invalid", "salah", "ip")).toBeNull();
    expect(await checkPassword("eksekutif@uji.example.invalid", SYNTHETIC_PASSWORD, "ip")).toBeNull();
    expect(await checkPassword("manajer@uji.example.invalid", SYNTHETIC_PASSWORD, "ip")).toMatchObject({ name: "Manajer Training Uji" });
  });
  it("kode TOTP dan kode pemulihan hanya berlaku sekali; rahasia tersimpan terenkripsi", async () => {
    const secret = new Secret({ size: 20 }).base32, id = who("maker").userId;
    await asSystem((db) => db.update(s.users).set({ totpSecret: encrypt(secret) }).where(eq(s.users.id, id)));
    const [u] = await asSystem((db) => db.select().from(s.users).where(eq(s.users.id, id))); expect(u!.totpSecret).not.toContain(secret); expect(decrypt(u!.totpSecret!)).toBe(secret);
    const code = new TOTP({ secret: Secret.fromBase32(secret) }).generate();
    expect(await asSystem((db) => verifyTotp(db, id, code))).toBe(true); expect(await asSystem((db) => verifyTotp(db, id, code))).toBe(false); expect(await asSystem((db) => verifyTotp(db, id, "abc"))).toBe(false);
    const codes = await asSystem((db) => issueRecoveryCodes(db, id)); expect(new Set(codes).size).toBe(10);
    expect(await asSystem((db) => useRecoveryCode(db, id, codes[0]!.toUpperCase()))).toBe(true); expect(await asSystem((db) => useRecoveryCode(db, id, codes[0]!))).toBe(false);
  });
  it("tautan akun sekali pakai, dan tautan baru membatalkan yang lama", async () => {
    const [u] = await asSystem((db) => db.select().from(s.users).where(eq(s.users.id, who("mutu").userId)));
    const a = await asSystem((db) => sendAccountEmail(db, u!, "reset_password")), b = await asSystem((db) => sendAccountEmail(db, u!, "reset_password"));
    expect(await asSystem((db) => consumeToken(db, a, ["reset_password"]))).toBeNull(); expect(await asSystem((db) => consumeToken(db, b, ["verify_email"]))).toBeNull(); expect(await asSystem((db) => consumeToken(db, b, ["reset_password"]))).toMatchObject({ id: u!.id }); expect(await asSystem((db) => consumeToken(db, b, ["reset_password"]))).toBeNull();
    const [n] = await asSystem((db) => db.select().from(s.authTokens).where(and(eq(s.authTokens.userId, u!.id), sql`${s.authTokens.tokenHash} = ${b}`))); expect(n).toBeUndefined();
  });
});
describe("matriks peran", () => {
  it("tidak ada satu peran pun yang memegang dua tahap persetujuan", () => {
    const stages = ["certification.submit", "certification.check", "certification.approve"];
    for (const [code, r] of Object.entries(ROLES)) expect((r.permissions as string[]).filter((p) => stages.includes(p)).length, code).toBeLessThanOrEqual(1);
    expect(Object.keys(ROLES)).toHaveLength(15);
  });
  it("semua pasangan peran staf yang menggabungkan dua tahap ditolak", () => {
    const stage = (c: string) => (ROLES[c as RoleCode].permissions as string[]).filter((p) => ["certification.submit", "certification.check", "certification.approve", "users.write"].includes(p)), codes = Object.keys(ROLES).filter((c) => ROLES[c as RoleCode].scope === "staff") as RoleCode[];
    for (const a of codes) for (const b of codes) if (a < b && new Set([...stage(a), ...stage(b)]).size > 1 && stage(a).length && stage(b).length) expect(roleProblem([a, b]), `${a}+${b}`).toMatch(/pemisahan tugas/);
    expect(CONFLICTING_ROLES.length).toBeGreaterThan(5); expect(roleProblem(["instructor", "executive"])).toMatch(/tidak dapat digabung/);
  });
});
describe("konfigurasi server", () => {
  const hex = (c: string) => c.repeat(64);
  const good = { APP_URL: "https://cert.rtiinstitute.id", DATABASE_URL: "postgresql://rticert_app:rekaan@ep-uji-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require", AUTH_SECRET: hex("a"), TOTP_ENCRYPTION_KEY: hex("b"), AUTH_RATE_LIMIT_SECRET: hex("c"), CRON_SECRET: hex("d") };
  it("menyebut variabel yang bermasalah dan menolak akun pemilik database", () => {
    expect(configProblems(good)).toEqual([]);
    expect(configProblems({})).toEqual(["DATABASE_URL", "APP_URL", "AUTH_SECRET", "TOTP_ENCRYPTION_KEY", "AUTH_RATE_LIMIT_SECRET", "CRON_SECRET"]);
    expect(configProblems({ ...good, DATABASE_URL: good.DATABASE_URL.replace("rticert_app", "neondb_owner") })).toEqual(["DATABASE_URL"]);
    expect(configProblems({ ...good, CRON_SECRET: good.AUTH_SECRET })).toEqual(["CRON_SECRET"]);
    expect(configProblems({ ...good, INTEGRATION_API_SECRET: "pendek" })).toEqual(["INTEGRATION_API_SECRET"]);
  });
  it("koneksi jarak jauh selalu memeriksa sertifikat server", () => {
    expect(new URL(secureUrl(good.DATABASE_URL)).searchParams.get("sslmode")).toBe("verify-full");
    expect(new URL(secureUrl(good.DATABASE_URL.split("?")[0]!)).searchParams.get("sslmode")).toBe("verify-full");
    expect(() => secureUrl(good.DATABASE_URL.replace("require", "disable"))).toThrow(/SSL/);
  });
  it("data referensi diisi sekali dan undangan administrator berhenti setelah ada yang aktif", async () => {
    const invited = () => asSystem((db) => db.select({ email: s.users.email, status: s.users.status }).from(s.users).where(sql`${s.users.email} like 'pertama%'`).orderBy(s.users.email));
    expect(await prepare({ ADMIN_EMAIL: "pertama@uji.example.invalid", ADMIN_NAME: "Pertama" })).toEqual({ seeded: false, invited: false }); expect(await invited()).toEqual([]);
    await asSystem((db) => db.update(s.users).set({ deletedAt: new Date() }).where(sql`${s.users.id} in (select user_id from user_roles where role_code = 'super_admin')`));
    expect((await prepare({ ADMIN_EMAIL: "Pertama-salah@uji.example.invalid", ADMIN_NAME: "Pertama" })).invited).toBe(true);
    expect((await prepare({ ADMIN_EMAIL: "pertama@uji.example.invalid", ADMIN_NAME: "Pertama" })).invited).toBe(true);
    expect((await prepare({ ADMIN_EMAIL: "pertama@uji.example.invalid", ADMIN_NAME: "Pertama" })).invited).toBe(false);
    expect(await invited()).toEqual([{ email: "pertama-salah@uji.example.invalid", status: "disabled" }, { email: "pertama@uji.example.invalid", status: "invited" }]);
    const live = await asSystem((db) => db.select({ id: s.authTokens.id }).from(s.authTokens).innerJoin(s.users, eq(s.users.id, s.authTokens.userId)).where(sql`${s.users.email} = 'pertama-salah@uji.example.invalid' and ${s.authTokens.usedAt} is null`)); expect(live).toEqual([]);
  });
});
