import { createServer, type Server } from "node:net";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { env } from "@/lib/env";
import { asSystem, closeDb, withDb, type DbIdentity } from "@/db/client";
import * as s from "@/db/schema";
import { grade, saveAnswers, startAttempt, submitAttempt } from "@/lib/exams";
import { applyImport, createImport } from "@/lib/imports";
import { authentic, integrationKey, receiveResults, signature } from "@/lib/integration";
import { dailyScan, runJobs } from "@/lib/jobs";
import { addDays, addMonths, fmtRange, today } from "@/lib/labels";
import { kpis, REPORTS } from "@/lib/metrics";
import { queueEmail } from "@/lib/notify";
import { saveRecord } from "@/lib/records";
import { decideEnrollment, enroll } from "@/lib/training";
import { readTable, writeXlsx } from "@/lib/xlsx";
import type { Actor } from "@/lib/auth";
import { ROLES, type RoleCode } from "@/lib/rbac";
import { seedSynthetic, type Synthetic } from "../scripts/synthetic";
import { resetDatabase } from "./reset";

let x: Synthetic;
const who = (k: string) => x.people[k]!;
const as = <T>(k: string, run: Parameters<typeof withDb<T>>[1]) => withDb<T>({ scope: "staff", userId: who(k).userId } satisfies DbIdentity, run);
const actor = (k: string, role: RoleCode) => ({ ...who(k), perms: new Set<string>(ROLES[role].permissions), scope: "staff" }) as unknown as Actor;
const failure = async (p: Promise<unknown>) => { try { await p; } catch (e) { let m = "", c = e as Error | undefined; while (c) { m += ` ${c.message}`; c = c.cause as Error | undefined; } return m; } throw new Error("Seharusnya gagal."); };
beforeAll(async () => { await resetDatabase(); x = await seedSynthetic(); });
afterAll(closeDb);

describe("tanggal", () => {
  it("menambah bulan tanpa melompati akhir bulan", () => { expect(addMonths("2027-01-31", 1)).toBe("2027-02-28"); expect(addMonths("2028-02-29", 12)).toBe("2029-02-28"); expect(addDays("2026-12-31", 1)).toBe("2027-01-01"); expect(fmtRange("2027-02-08", "2027-02-10")).toMatch(/^8.10 Februari 2027$/); });
});
describe("Excel dan CSV", () => {
  it("hasil ekspor dapat dibaca kembali, termasuk karakter khusus dan teks mirip rumus", () => {
    const r = readTable("a.xlsx", writeXlsx([{ name: "Uji", head: ["Nama", "Nilai"], rows: [["=HYPERLINK(\"http://x\")", 5], ["Ana & <Budi>", null], [" ", " "]] }]));
    expect(r.rows.map((q) => q.data)).toEqual([{ Nama: "=HYPERLINK(\"http://x\")", Nilai: "5" }, { Nama: "Ana & <Budi>", Nilai: "" }]);
  });
  it("CSV titik koma, kutip, dan BOM terbaca", () => { expect(readTable("a.csv", new TextEncoder().encode("\uFEFFNama;Email\r\n\"Sari; M.M.\";a@b.id\r\n")).rows[0]!.data).toEqual({ Nama: "Sari; M.M.", Email: "a@b.id" }); });
  it("menolak berkas palsu", () => { expect(() => readTable("a.xlsx", new TextEncoder().encode("bukan excel"))).toThrow(/xlsx/); expect(() => readTable("a.exe", new Uint8Array(4))).toThrow(); });
});
describe("impor", () => {
  const sheet = (head: string[], rows: (string | number | null)[][]) => writeXlsx([{ name: "Data", head, rows }]);
  it("menyimpan baris valid saja dan mencatat duplikat", async () => {
    const id = await as("maker", (db) => createImport(db, who("maker"), "participants", "p.xlsx", sheet(["Nama Peserta", "E-mail", "Perusahaan"], [["Impor Satu Uji", "impor1@uji.example.invalid", "PT Uji"], ["Impor Dua Uji", "bukan-email", ""], ["Sudah Ada", "PESERTA1@uji.example.invalid", ""], ["Kembar", "impor1@uji.example.invalid", ""]])));
    const [j] = await asSystem((db) => db.select().from(s.importJobs).where(eq(s.importJobs.id, id))); expect(j).toMatchObject({ totalRows: 4, errorRows: 1, duplicateRows: 2, status: "preview" });
    expect(await as("maker", (db) => applyImport(db, who("maker"), id, "apply"))).toBe(1); expect(await failure(as("maker", (db) => applyImport(db, who("maker"), id, "apply")))).toMatch(/pratinjau/);
  });
  it("sertifikat historis mempertahankan nomor dan wajib disetujui orang lain", async () => {
    const id = await as("maker", (db) => createImport(db, who("maker"), "historical_certificates", "lama.xlsx", sheet(["Nomor sertifikat", "Nama", "Email", "Program", "Tanggal terbit", "Berlaku sampai"], [["LAMA/001/2021", "Orang Lama Uji", "lama1@uji.example.invalid", "Program Lama", 44197, "01/01/2022"], ["LAMA/002/2021", "Orang Lama Dua", "lama2@uji.example.invalid", "Program Lama", "31/02/2021", ""]])));
    expect(await failure(as("maker", (db) => applyImport(db, who("maker"), id, "apply")))).toMatch(/alur yang berbeda/); expect(await as("maker", (db) => applyImport(db, who("maker"), id, "submit"))).toBe(1);
    expect(await failure(as("maker", (db) => applyImport(db, who("maker"), id, "approve")))).toMatch(/sendiri/); expect(await as("approver", (db) => applyImport(db, who("approver"), id, "approve"))).toBe(1);
    const [c] = await asSystem((db) => db.select().from(s.certificates)); expect(c).toMatchObject({ certificateNo: "LAMA/001/2021", status: "expired", validUntil: "2022-01-01", importJobId: id }); expect(c!.issuedAt.toISOString()).toBe("2020-12-31T17:00:00.000Z");
  });
});
describe("data induk", () => {
  const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
  it("menolak perubahan yang menimpa versi lebih baru dan isian yang tidak sah", async () => {
    const a = actor("manajer", "training_manager"), v = { code: "KAT-UJI", name: "Kategori Uji" }, id = await as("manajer", (db) => saveRecord(db, a, "categories", null, form(v)));
    await as("manajer", (db) => saveRecord(db, a, "categories", id, form({ ...v, name: "Nama Baru", version: "1" }))); expect(await failure(as("manajer", (db) => saveRecord(db, a, "categories", id, form({ ...v, version: "1" }))))).toMatch(/diubah orang lain/);
    expect(await failure(as("manajer", (db) => saveRecord(db, a, "categories", null, form({ code: "huruf kecil", name: "x" }))))).toMatch(/huruf besar/);
    expect(await failure(as("manajer", (db) => saveRecord(db, a, "schemes", null, form({ code: "SKM-X", name: "Kompetensi tanpa dasar", certificateType: "competency", numberCode: "CMP", issuingAuthority: "rti", status: "active" }))))).toMatch(/dasar kewenangan/);
  });
  it("honorarium tidak dapat diubah tanpa izin khusus", async () => {
    await as("superadmin", (db) => saveRecord(db, actor("superadmin", "super_admin"), "instructors", x.instructor.id, form({ code: "INS-01", name: "Raka Prasetya Uji, M.Kom.", kind: "instructor", status: "active", honorariumPerDay: "1", version: "1" })));
    expect((await asSystem((db) => db.select().from(s.instructors).where(eq(s.instructors.id, x.instructor.id))))[0]!.honorariumPerDay).toBe(5_000_000);
  });
});
describe("ujian daring", () => {
  it("mengacak soal, menyembunyikan kunci, menilai otomatis, dan membatasi percobaan", async () => {
    const now = Date.now(), [exam] = await asSystem((db) => db.insert(s.examinations).values({ batchId: x.done.id, bankId: x.bank.id, title: "Ujian akhir", kind: "final", opensAt: new Date(now - 60_000), closesAt: new Date(now + 3_600_000), questionCount: 10, durationMinutes: 30, maxAttempts: 1 }).returning());
    const pid = x.persons[0]!.id, id = await asSystem((db) => startAttempt(db, who("peserta1"), pid, exam!.id)); expect(await asSystem((db) => startAttempt(db, who("peserta1"), pid, exam!.id))).toBe(id);
    const [a] = await asSystem((db) => db.select().from(s.examinationAttempts).where(eq(s.examinationAttempts.id, id))); expect(a!.questionSet).toHaveLength(10);
    expect(await failure(asSystem((db) => saveAnswers(db, x.persons[1]!.id, id, {})))).toMatch(/tidak ditemukan/);
    await asSystem((db) => saveAnswers(db, pid, id, Object.fromEntries(a!.questionSet.map((q, i) => [q.id, i < 8 ? q.key! : q.options.find((o) => o !== q.key)!])))); expect(await asSystem((db) => submitAttempt(db, who("peserta1"), pid, id))).toEqual({ score: 80, passed: true });
    expect(await failure(asSystem((db) => submitAttempt(db, who("peserta1"), pid, id)))).toMatch(/sudah dikumpulkan/); expect(await failure(asSystem((db) => startAttempt(db, who("peserta1"), pid, exam!.id)))).toMatch(/sudah habis/);
  });
  it("esai menunggu penilaian pengajar", async () => {
    const now = Date.now(), { exam } = await asSystem(async (db) => { const [b] = await db.insert(s.questionBanks).values({ code: "ESAI", name: "Esai" }).returning(); await db.insert(s.questions).values({ bankId: b!.id, kind: "essay", prompt: "Jelaskan.", points: 10 }); const [exam] = await db.insert(s.examinations).values({ batchId: x.done.id, bankId: b!.id, title: "Studi kasus", kind: "quiz", opensAt: new Date(now - 1000), closesAt: new Date(now + 60_000), questionCount: 1 }).returning(); return { exam: exam! }; });
    const pid = x.persons[1]!.id, id = await asSystem((db) => startAttempt(db, who("peserta2"), pid, exam.id)); expect(await asSystem((db) => submitAttempt(db, who("peserta2"), pid, id))).toEqual({ score: null, passed: null });
    const [a] = await asSystem((db) => db.select().from(s.examinationAttempts).where(eq(s.examinationAttempts.id, id))); expect(await failure(asSystem((db) => grade(db, who("maker"), id, { [a!.questionSet[0]!.id]: 11 })))).toMatch(/bobot/); expect(await asSystem((db) => grade(db, who("maker"), id, { [a!.questionSet[0]!.id]: 7 }))).toMatchObject({ score: 70 });
  });
});
describe("integrasi TrainLive", () => {
  const body = () => JSON.stringify({ batchNo: x.done.batchNo, participants: [{ email: "Peserta3@uji.example.invalid", attendance: [{ session: 1, status: "present" }], scores: [{ kind: "post", score: 91 }] }, { email: "asing@uji.example.invalid" }] });
  it("tertutup sampai diaktifkan, lalu idempoten", async () => {
    const send = (key: string, raw = body()) => asSystem((db) => receiveResults(db, "trainlive", key, raw)); expect((await send("kunci-0001")).status).toBe(403);
    await asSystem((db) => db.update(s.integrationConfigs).set({ enabled: true }).where(eq(s.integrationConfigs.code, "trainlive")));
    expect((await send("kunci-0001")).body).toMatchObject({ attendance: 1, scores: 1, rejected: [{ email: "asing@uji.example.invalid", reason: "not_enrolled" }] }); expect((await send("kunci-0001")).body).toMatchObject({ replayed: true });
    expect((await send("kunci-0001", JSON.stringify({ batchNo: "LAIN", participants: [{ email: "a@b.id" }] }))).status).toBe(409); expect((await send("kunci-0002", "{}")).status).toBe(422);
  });
  it("menolak tanda tangan salah, kunci sistem lain, dan waktu kedaluwarsa", () => {
    const ts = String(Math.floor(Date.now() / 1000)), raw = body(), h = (t: string, g: string) => new Headers({ "x-rti-timestamp": t, "x-rti-signature": g });
    expect(authentic("trainlive", h(ts, signature(integrationKey("trainlive"), ts, raw)), raw)).toBe(true); expect(authentic("trainlive", h(ts, signature(integrationKey("camsrti"), ts, raw)), raw)).toBe(false); expect(authentic("trainlive", h(ts, signature(integrationKey("trainlive"), ts, raw)), raw + " ")).toBe(false);
    const old = String(Number(ts) - 600); expect(authentic("trainlive", h(old, signature(integrationKey("trainlive"), old, raw)), raw)).toBe(false);
  });
});
describe("email dan pekerjaan latar", () => {
  const received: string[] = [];
  let server: Server, reject = false;
  beforeAll(async () => {
    server = createServer((c) => { let data = false, buf = ""; c.write("220 uji\r\n"); c.on("error", () => {}); c.on("data", (d) => { for (const line of d.toString().split("\r\n")) { if (data) { if (line === ".") { data = false; received.push(buf); buf = ""; c.write("250 ok\r\n"); } else buf += `${line}\n`; continue; } if (/^EHLO/i.test(line)) c.write("250 uji\r\n"); else if (/^MAIL/i.test(line)) c.write(reject ? "451 sibuk\r\n" : "250 ok\r\n"); else if (/^RCPT/i.test(line)) c.write("250 ok\r\n"); else if (/^DATA/i.test(line)) { data = true; c.write("354 go\r\n"); } else if (/^QUIT/i.test(line)) c.end("221 bye\r\n"); else if (line) c.write("250 ok\r\n"); } }); });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const originalSmtp = env.smtp;
    vi.spyOn(env, "smtp").mockImplementation(() => {
      const config = originalSmtp();
      // Relay palsu tanpa kredensial hanya tersedia di pengujian ini; kode aplikasi tetap mewajibkan TLS.
      return config?.host === "127.0.0.1" && config.port === (server.address() as { port: number }).port && !config.auth ? { ...config, requireTLS: false } : config;
    });
  });
  afterAll(() => { vi.restoreAllMocks(); server.close(); delete process.env.SMTP_HOST; });
  it("menahan email tanpa SMTP, mengirimnya setelah SMTP diatur, dan tidak mengirim ganda", async () => {
    const before = await asSystem((db) => db.select({ n: sql<number>`count(*)::int` }).from(s.notifications)); expect(before[0]!.n).toBeGreaterThan(7);
    expect((await runJobs()).held).toBeGreaterThan(7); expect(received).toHaveLength(0);
    Object.assign(process.env, { SMTP_HOST: "127.0.0.1", SMTP_PORT: String((server.address() as { port: number }).port), SMTP_FROM: "RTI Institute <uji@example.invalid>" });
    const t = await runJobs(); expect(t.dead + t.failed).toBe(0); expect(received).toHaveLength(before[0]!.n); expect(received.join("\n")).toMatch(/peserta1@uji\.example\.invalid/); await runJobs(); expect(received).toHaveLength(before[0]!.n);
  });
  it("mencoba ulang kegagalan sementara lalu berhenti pada percobaan kelima", async () => {
    reject = true; await asSystem((db) => queueEmail(db, { template: "ticket.update", to: "gagal@uji.example.invalid", key: "uji-gagal", vars: {} }));
    for (let i = 0; i < 5; i++) { await runJobs(); await asSystem((db) => db.update(s.jobs).set({ runAt: new Date() }).where(eq(s.jobs.status, "queued"))); }
    const [n] = await asSystem((db) => db.select().from(s.notifications).where(eq(s.notifications.idempotencyKey, "uji-gagal"))); expect(n!.status).toBe("dead"); expect(await asSystem((db) => db.select().from(s.notificationDeliveryLogs).where(eq(s.notificationDeliveryLogs.notificationId, n!.id)))).toHaveLength(5); reject = false;
  });
  it("pengingat jadwal terkirim satu kali walau pemindaian diulang", async () => {
    const p = x.persons[6]!; await asSystem((db) => db.update(s.trainingBatches).set({ startsOn: addDays(today(), 3), endsOn: addDays(today(), 3) }).where(eq(s.trainingBatches.id, x.open.id)));
    await as("maker", async (db) => { const e = await enroll(db, who("maker"), { batchId: x.open.id, participantId: p.id, channel: "admin" }); await decideEnrollment(db, who("maker"), e.id, "confirmed", null); }); expect((await dailyScan()).reminders).toBe(1); expect((await dailyScan()).reminders).toBe(0);
  });
});
describe("dasbor dan laporan", () => {
  it("seluruh laporan berjalan dengan semua saringan dan jumlah kolom sesuai judulnya", async () => {
    const p = { from: "2020-01-01", to: "2027-12-31" };
    await as("eksekutif", async (db) => { for (const [k, r] of Object.entries(REPORTS)) { const rows = await r.run(db, p); if (!["efektivitas", "asesmen"].includes(k)) expect(rows.length, k).toBeGreaterThan(0); for (const row of rows) expect(row.length, k).toBe(r.head.length); await r.run(db, { ...p, categoryId: x.cyb.id, programId: x.p1.id, clientId: x.clientA.id, instructorId: x.instructor.id }); }
      const k = await kpis(db, p); expect(k).toMatchObject({ clients: 2, programs: 3, instructors: 2, held: 0 }); expect(k.participants).toBe(10); });
  });
});
