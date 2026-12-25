// Data sintetis untuk pengujian. Semua nama, email, dan nomor telepon di bawah ini rekaan.
import { eq } from "drizzle-orm";
import { asSystem, withDb } from "@/db/client";
import * as s from "@/db/schema";
import { baseDesign } from "@/lib/certificate-pdf";
import { hashPassword } from "@/lib/crypto";
import { addDays, today } from "@/lib/labels";
import type { RoleCode } from "@/lib/rbac";
import { seedReference } from "@/lib/reference-data";
import { publishTemplate, saveTemplate } from "@/lib/templates";
import { decideEnrollment, enroll } from "@/lib/training";

export const SYNTHETIC_PASSWORD = "uji-lokal-merpati-biru-77";
const at = (day: string, time: string) => new Date(`${day}T${time}:00+07:00`);
export type Person = { userId: string; name: string };

export async function seedSynthetic() {
  const day = today();
  const passwordHash = await hashPassword(SYNTHETIC_PASSWORD);
  const base = await asSystem(async (db) => {
    await seedReference(db);
    const [clientA, clientB] = await db.insert(s.corporateClients).values([
      { code: "UJI-A", name: "Bank Contoh Nusantara", industry: "Perbankan", city: "Jakarta", dataProcessingBasis: "Perjanjian pemrosesan data 001/UJI/2026" },
      { code: "UJI-B", name: "Asuransi Contoh Sentosa", industry: "Asuransi", city: "Bandung", dataProcessingBasis: "Perjanjian pemrosesan data 002/UJI/2026" },
    ]).returning();
    const [instructor, other] = await db.insert(s.instructors).values([{ code: "INS-01", name: "Raka Prasetya Uji, M.Kom.", expertise: "Keamanan siber", honorariumPerDay: 5_000_000 }, { code: "INS-02", name: "Laras Widuri Uji, M.M.", expertise: "Manajemen risiko", honorariumPerDay: 6_000_000 }]).returning();
    const [assessor] = await db.insert(s.assessors).values({ code: "ASE-01", name: "Bagas Wicaksana Uji", competencyField: "Keamanan informasi", authorityReference: "Penunjukan asesor sintetis 01", licenseNo: "UJI-0001", licenseValidUntil: addDays(day, 400) }).returning();
    const [cyb, risk] = await db.insert(s.trainingCategories).values([{ code: "CYB", name: "Cybersecurity" }, { code: "RSK", name: "Manajemen Risiko" }]).returning();
    const [room, zoom] = await db.insert(s.trainingVenues).values([{ code: "R-01", name: "Ruang Kelas Contoh 1", kind: "room", city: "Jakarta", capacity: 30, equipment: "Proyektor, papan tulis" }, { code: "ONL-01", name: "Ruang Daring Contoh", kind: "online_room", meetingUrl: "https://meet.example.invalid/kelas" }]).returning();
    const [framework] = await db.insert(s.competencyFrameworks).values({ code: "KRG-UJI", name: "Kerangka Kompetensi Contoh" }).returning();
    const comps = await db.insert(s.competencies).values([{ code: "KOM-01", name: "Analisis risiko siber", frameworkId: framework!.id }, { code: "KOM-02", name: "Respons insiden", frameworkId: framework!.id }]).returning();
    return { clientA: clientA!, clientB: clientB!, instructor: instructor!, other: other!, assessor: assessor!, cyb: cyb!, risk: risk!, room: room!, zoom: zoom!, comps };
  });

  const people = await asSystem(async (db) => {
    const out: Record<string, Person> = {};
    const make = async (key: string, role: RoleCode, name: string, link: Partial<typeof s.users.$inferInsert> = {}) => {
      const [u] = await db.insert(s.users).values({ email: `${key}@uji.example.invalid`, name, passwordHash, status: "active", emailVerifiedAt: new Date(), ...link }).returning();
      await db.insert(s.userRoles).values({ userId: u!.id, roleCode: role });
      out[key] = { userId: u!.id, name };
    };
    await make("superadmin", "super_admin", "Super Admin Uji"); await make("eksekutif", "executive", "Eksekutif Uji"); await make("manajer", "training_manager", "Manajer Training Uji"); await make("maker", "training_admin", "Admin Training Uji");
    await make("koordinator", "program_coordinator", "Koordinator Uji"); await make("registrasi", "registration_officer", "Petugas Registrasi Uji"); await make("checker", "certification_officer", "Petugas Sertifikasi Uji"); await make("approver", "certification_approver", "Pejabat Penyetuju Uji");
    await make("mutu", "quality_assurance", "Penjamin Mutu Uji"); await make("keuangan", "finance_officer", "Petugas Keuangan Uji");
    await make("instruktur", "instructor", base.instructor.name, { instructorId: base.instructor.id }); await make("instruktur2", "instructor", base.other.name, { instructorId: base.other.id }); await make("fasilitator", "facilitator", "Fasilitator Uji", { instructorId: base.instructor.id }); await make("asesor", "assessor", base.assessor.name, { assessorId: base.assessor.id });
    await make("korporat-a", "corporate_admin", "Admin Bank Contoh", { clientId: base.clientA.id }); await make("korporat-b", "corporate_admin", "Admin Asuransi Contoh", { clientId: base.clientB.id });
    return out;
  });
  const staff = (key: string) => ({ scope: "staff" as const, userId: people[key]!.userId });

  const templates = await withDb(staff("checker"), async (db) => {
    const signatories = [{ name: "Nama Direktur (Contoh)", title: "Direktur RTI Institute" }, { name: "Nama Manajer (Contoh)", title: "Manajer Sertifikasi" }];
    const a = await saveTemplate(db, people.checker!, { id: null, code: "TPL-TRN", name: "Penyelesaian pelatihan", certificateType: "completion", design: { ...baseDesign("completion"), signatories } });
    const b = await saveTemplate(db, people.checker!, { id: null, code: "TPL-CMP", name: "Kompetensi", certificateType: "competency", design: { ...baseDesign("competency"), signatories } });
    return { trn: a.id, cmp: b.id };
  });
  await withDb(staff("approver"), async (db) => { await publishTemplate(db, people.approver!, templates.trn, 1); await publishTemplate(db, people.approver!, templates.cmp, 1); });

  const data = await asSystem(async (db) => {
    const [trn, cmp] = await db.insert(s.certificationSchemes).values([
      { code: "SKM-TRN", name: "Penyelesaian pelatihan", certificateType: "completion", numberCode: "TRN", validityMonths: 36, renewalCpdPoints: 0, templateId: templates.trn },
      { code: "SKM-CMP", name: "Kompetensi analis keamanan (contoh)", certificateType: "competency", numberCode: "CMP", validityMonths: 24, renewalCpdPoints: 20, authorityReference: "Dasar kewenangan sintetis untuk pengujian", authorityValidUntil: addDays(day, 700), templateId: templates.cmp },
    ]).returning();
    await db.insert(s.eligibilityRules).values([{ schemeId: trn!.id, ruleType: "min_attendance", threshold: 80 }, { schemeId: trn!.id, ruleType: "min_score", threshold: 70 }, { schemeId: cmp!.id, ruleType: "min_attendance", threshold: 80 }, { schemeId: cmp!.id, ruleType: "competent" }]);
    const [p1, p2, p3] = await db.insert(s.trainingPrograms).values([
      { code: "CYB-101", title: "Fondasi Keamanan Siber untuk Lembaga Keuangan", titleEn: "Cybersecurity Foundations for Financial Institutions", categoryId: base.cyb.id, schemeId: trn!.id, durationHours: 16, cpdPoints: 10, price: 4_500_000, status: "published", method: "offline", description: "Program contoh untuk pengujian alur pelatihan.", objectives: "Peserta mampu mengenali ancaman dan menerapkan kontrol dasar." },
      { code: "CYB-201", title: "Sertifikasi Analis Keamanan (Contoh)", categoryId: base.cyb.id, schemeId: cmp!.id, durationHours: 24, cpdPoints: 20, price: 9_000_000, status: "published", method: "hybrid", description: "Program contoh dengan asesmen kompetensi." },
      { code: "RSK-110", title: "Dasar Manajemen Risiko Operasional", categoryId: base.risk.id, schemeId: trn!.id, durationHours: 8, price: 2_750_000, status: "published", method: "online", description: "Program contoh kelas daring." },
    ]).returning();
    await db.insert(s.trainingSyllabuses).values([{ programId: p1!.id, sequence: 1, topic: "Lanskap ancaman", hours: 8 }, { programId: p1!.id, sequence: 2, topic: "Kontrol dan respons insiden", hours: 8 }]);
    await db.insert(s.programCompetencies).values(base.comps.map((c) => ({ programId: p1!.id, competencyId: c.id })));
    const [bank] = await db.insert(s.questionBanks).values({ code: "SOAL-CYB", name: "Bank soal keamanan siber", programId: p1!.id }).returning();
    await db.insert(s.questions).values(Array.from({ length: 12 }, (_, i) => ({ bankId: bank!.id, kind: "choice", difficulty: i % 3 === 0 ? "hard" : "medium", prompt: `Soal contoh ${i + 1}: tindakan mana yang paling tepat?`, options: `Jawaban benar ${i + 1}\nPengalih A${i + 1}\nPengalih B${i + 1}\nPengalih C${i + 1}`, answerKey: `Jawaban benar ${i + 1}` })));
    // Kelas pertama berlangsung kemarin supaya seluruh alur sampai penutupan dapat diuji hari ini.
    const [done, open, corp] = await db.insert(s.trainingBatches).values([
      { batchNo: "CYB-101/2026/01", programId: p1!.id, startsOn: addDays(day, -2), endsOn: addDays(day, -1), capacity: 20, instructorId: base.instructor.id, assessorId: base.assessor.id, coordinatorId: people.koordinator!.userId, venueId: base.room.id, status: "running" },
      { batchNo: "RSK-110/2027/01", programId: p3!.id, startsOn: addDays(day, 21), endsOn: addDays(day, 21), capacity: 2, instructorId: base.other.id, venueId: base.zoom.id, method: "online", status: "open", registrationOpen: true },
      { batchNo: "CYB-201/2027/01", programId: p2!.id, startsOn: addDays(day, 30), endsOn: addDays(day, 32), capacity: 15, trainingType: "corporate", clientId: base.clientA.id, instructorId: base.instructor.id, assessorId: base.assessor.id, venueId: base.room.id, method: "hybrid", status: "planned" },
    ]).returning();
    await db.insert(s.trainingSessions).values([
      { batchId: done!.id, sequence: 1, topic: "Lanskap ancaman", startsAt: at(addDays(day, -2), "09:00"), endsAt: at(addDays(day, -2), "16:00") }, { batchId: done!.id, sequence: 2, topic: "Kontrol dan respons insiden", startsAt: at(addDays(day, -1), "09:00"), endsAt: at(addDays(day, -1), "16:00") },
      { batchId: open!.id, sequence: 1, topic: "Dasar risiko operasional", startsAt: at(addDays(day, 21), "09:00"), endsAt: at(addDays(day, 21), "16:00") }, { batchId: corp!.id, sequence: 1, topic: "Pembukaan dan asesmen awal", startsAt: at(addDays(day, 30), "09:00"), endsAt: at(addDays(day, 30), "16:00") },
    ]);
    const NAMES = ["Adinda Larasati Uji", "Bimo Saputro Uji, S.E.", "Citra Maharani Uji", "Dimas Anggara Uji, S.Kom.", "Eka Puspita Uji", "Fajar Nugroho Uji", "Gita Permata Uji, M.M.", "Hendra Wijaya Uji"];
    const persons = await db.insert(s.participants).values(NAMES.map((fullName, i) => ({ participantNo: `PST-UJI-${String(i + 1).padStart(4, "0")}`, fullName, email: `peserta${i + 1}@uji.example.invalid`, phone: `0800-000-00${String(i + 1).padStart(2, "0")}`, institution: i < 3 ? base.clientA.name : i < 6 ? base.clientB.name : "Mandiri", position: "Staf", clientId: i < 3 ? base.clientA.id : i < 6 ? base.clientB.id : null }))).returning();
    for (const [i, p] of persons.entries()) {
      const [u] = await db.insert(s.users).values({ email: p.email, name: p.fullName, passwordHash, status: "active", emailVerifiedAt: new Date(), participantId: p.id }).returning();
      await db.insert(s.userRoles).values({ userId: u!.id, roleCode: "participant" });
      people[`peserta${i + 1}`] = { userId: u!.id, name: p.fullName };
    }
    return { trn: trn!, cmp: cmp!, p1: p1!, p2: p2!, p3: p3!, bank: bank!, done: done!, open: open!, corp: corp!, persons };
  });
  const enrolled = await withDb(staff("maker"), async (db) => {
    const ids: string[] = [];
    for (const p of data.persons) { const e = await enroll(db, people.maker!, { batchId: data.done.id, participantId: p.id, channel: "admin" }); await decideEnrollment(db, people.maker!, e.id, "confirmed", null); ids.push(e.id); }
    return ids;
  });
  const sessions = await asSystem((db) => db.select().from(s.trainingSessions).where(eq(s.trainingSessions.batchId, data.done.id)).orderBy(s.trainingSessions.sequence));
  return { ...base, ...data, people, enrolled, sessions, templates };
}
export type Synthetic = Awaited<ReturnType<typeof seedSynthetic>>;
