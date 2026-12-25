import "server-only";
import { eq, inArray, isNull, sql, and } from "drizzle-orm";
import type { Db } from "@/db/client";
import { certificateEvents, certificates, corporateClients, importJobs, instructors, learningHistories, participants } from "@/db/schema";
import { audit } from "./audit";
import type { Actor } from "./auth";
import { randomToken, sha256 } from "./crypto";
import { UserError } from "./errors";
import { today } from "./labels";
import { nextNumber } from "./numbering";
import { readTable } from "./xlsx";

type Who = Pick<Actor, "userId" | "name">;
type Kind = "text" | "email" | "date" | "number";
type ImportField = { key: string; label: string; type: Kind; required?: boolean; alias: string[] };
const f = (key: string, label: string, type: Kind, required: boolean, ...alias: string[]): ImportField => ({ key, label, type, required, alias });
export const IMPORTS: Record<string, { title: string; note: string; approval: boolean; fields: ImportField[] }> = {
  participants: { title: "Data peserta", note: "Peserta dengan email yang sudah ada dilewati.", approval: false, fields: [f("fullName", "Nama lengkap", "text", true, "nama", "nama peserta", "name"), f("email", "Email", "email", true, "e-mail", "alamat email"), f("phone", "Telepon", "text", false, "nomor telepon", "no hp", "hp", "whatsapp"), f("institution", "Institusi", "text", false, "perusahaan", "instansi", "company"), f("position", "Jabatan", "text", false, "posisi", "job title"), f("clientCode", "Kode perusahaan pelanggan", "text", false, "kode perusahaan")] },
  instructors: { title: "Data instruktur", note: "Instruktur dengan kode yang sudah ada dilewati.", approval: false, fields: [f("code", "Kode", "text", true, "kode instruktur"), f("name", "Nama dan gelar", "text", true, "nama"), f("email", "Email", "email", false), f("phone", "Telepon", "text", false, "no hp"), f("expertise", "Bidang keahlian", "text", false, "keahlian")] },
  learning_histories: { title: "Riwayat pelatihan", note: "Peserta dicocokkan lewat email dan harus sudah terdaftar.", approval: false, fields: [f("email", "Email peserta", "email", true, "email"), f("programTitle", "Nama program", "text", true, "program", "pelatihan"), f("completedOn", "Tanggal selesai", "date", true, "tanggal"), f("hours", "Jam", "number", false, "durasi"), f("finalScore", "Nilai akhir", "number", false, "nilai"), f("provider", "Penyelenggara", "text", false)] },
  historical_certificates: { title: "Sertifikat historis", note: "Nomor lama dipertahankan. Data baru tersimpan setelah pejabat penyetuju menerimanya.", approval: true, fields: [f("certificateNo", "Nomor sertifikat", "text", true, "no sertifikat", "nomor"), f("recipientName", "Nama pada sertifikat", "text", true, "nama", "nama peserta"), f("email", "Email peserta", "email", true, "email"), f("programTitle", "Nama program", "text", true, "program", "pelatihan"), f("issuedOn", "Tanggal terbit", "date", true, "tanggal", "tanggal sertifikat"), f("validUntil", "Berlaku sampai", "date", false, "masa berlaku"), f("hours", "Jam", "number", false, "durasi"), f("heldFrom", "Mulai pelatihan", "date", false), f("heldUntil", "Selesai pelatihan", "date", false), f("issuerName", "Penerbit", "text", false)] },
};
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
export function autoMap(kind: string, head: string[]) {
  const map: Record<string, string> = {};
  for (const field of IMPORTS[kind]!.fields) {
    const names = [field.label, field.key, ...field.alias].map(norm);
    const hit = names.map((n) => head.find((h) => norm(h) === n && !Object.values(map).includes(h))).find(Boolean);
    if (hit) map[field.key] = hit;
  }
  return map;
}
function convert(field: ImportField, raw: string): { value: string | number | null; error?: string } {
  const v = raw.trim();
  if (!v) return { value: null, error: field.required ? `${field.label} kosong` : undefined };
  if (field.type === "email") return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(v) && v.length <= 160 ? { value: v.toLowerCase() } : { value: null, error: `${field.label} tidak valid` };
  if (field.type === "number") { const n = Number(v.replace(",", ".")); return Number.isFinite(n) && n >= 0 ? { value: n } : { value: null, error: `${field.label} bukan angka` }; }
  if (field.type === "date") {
    // Excel menyimpan tanggal sebagai nomor hari sejak 30 Desember 1899.
    if (/^\d{5}(\.\d+)?$/.test(v)) return { value: new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(v)) * 86_400_000).toISOString().slice(0, 10) };
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v), d = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(v);
    const iso = m ? `${m[1]}-${m[2]}-${m[3]}` : d ? `${d[3]}-${d[2]!.padStart(2, "0")}-${d[1]!.padStart(2, "0")}` : "";
    const t = Date.parse(`${iso}T00:00:00Z`);
    return iso && !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === iso ? { value: iso } : { value: null, error: `${field.label} harus berformat HH/BB/TTTT atau TTTT-BB-HH` };
  }
  return v.length > 300 ? { value: null, error: `${field.label} terlalu panjang` } : { value: v };
}
export type Checked = { row: number; values: Record<string, string | number | null>; errors: string[]; duplicate: string | null };
export async function checkImport(db: Db, kind: string, rows: { row: number; data: Record<string, string> }[], mapping: Record<string, string>): Promise<Checked[]> {
  const spec = IMPORTS[kind]!;
  const out = rows.map((r): Checked => { const values: Checked["values"] = {}, errors: string[] = []; for (const field of spec.fields) { const c = convert(field, mapping[field.key] ? (r.data[mapping[field.key]!] ?? "") : ""); values[field.key] = c.value; if (c.error) errors.push(c.error); } return { row: r.row, values, errors, duplicate: null }; });
  const existing = async (list: string[], run: (part: string[]) => Promise<{ k: string | null }[]>) => { const found = new Set<string>(); for (let i = 0; i < list.length; i += 500) for (const x of await run(list.slice(i, i + 500))) if (x.k) found.add(x.k); return found; };
  const strs = (key: string) => [...new Set(out.map((r) => r.values[key]).filter((v): v is string => typeof v === "string"))];
  const emails = await existing(strs("email"), (p) => db.select({ k: sql<string>`lower(${participants.email})` }).from(participants).where(and(isNull(participants.deletedAt), inArray(sql`lower(${participants.email})`, p))));
  const codes = kind === "participants" ? await existing(strs("clientCode"), (p) => db.select({ k: corporateClients.code }).from(corporateClients).where(inArray(corporateClients.code, p))) : new Set<string>();
  const taken = kind === "instructors" ? await existing(strs("code"), (p) => db.select({ k: instructors.code }).from(instructors).where(inArray(instructors.code, p))) : kind === "historical_certificates" ? await existing(strs("certificateNo"), (p) => db.select({ k: certificates.certificateNo }).from(certificates).where(inArray(certificates.certificateNo, p))) : new Set<string>();
  const seen = new Set<string>();
  for (const r of out) {
    const v = r.values, key = kind === "participants" ? String(v.email) : kind === "instructors" ? String(v.code) : kind === "historical_certificates" ? String(v.certificateNo) : `${String(v.email)}|${String(v.programTitle)}|${String(v.completedOn)}`;
    if (kind === "participants" && v.clientCode && !codes.has(String(v.clientCode))) r.errors.push(`Kode perusahaan ${String(v.clientCode)} tidak ditemukan`);
    if (kind === "learning_histories" && v.email && !emails.has(String(v.email))) r.errors.push("Peserta belum terdaftar");
    if (kind === "learning_histories" && Number(v.finalScore ?? 0) > 100) r.errors.push("Nilai akhir melebihi 100");
    if (kind === "historical_certificates" && v.issuedOn && String(v.issuedOn) > today()) r.errors.push("Tanggal terbit berada di masa depan");
    if (kind === "historical_certificates" && v.validUntil && v.issuedOn && String(v.validUntil) < String(v.issuedOn)) r.errors.push("Masa berlaku berakhir sebelum tanggal terbit");
    if (seen.has(key)) r.duplicate = "Muncul lebih dari sekali di berkas ini";
    else if ((kind === "participants" && emails.has(key)) || taken.has(key)) r.duplicate = "Sudah ada di RTI CERT";
    seen.add(key);
  }
  return out;
}
export async function createImport(db: Db, who: Who, kind: string, name: string, bytes: Uint8Array) {
  if (!IMPORTS[kind]) throw new UserError("Pilih jenis data.");
  const { head, rows } = readTable(name, bytes);
  const mapping = autoMap(kind, head), checked = await checkImport(db, kind, rows, mapping);
  const [job] = await db.insert(importJobs).values({ kind, fileName: name.slice(-150), fileSha256: sha256(bytes), mapping, rows, totalRows: rows.length, errorRows: checked.filter((c) => c.errors.length).length, duplicateRows: checked.filter((c) => !c.errors.length && c.duplicate).length, makerId: who.userId }).returning({ id: importJobs.id });
  await audit(db, who, "import.preview", "import_jobs", job!.id, { kind, rows: rows.length });
  return job!.id;
}
export async function remapImport(db: Db, who: Who, id: string, mapping: Record<string, string>) {
  const [job] = await db.select().from(importJobs).where(eq(importJobs.id, id)).for("update");
  if (!job || job.status !== "preview" || job.makerId !== who.userId) throw new UserError("Pemetaan hanya dapat diubah oleh pengunggah selama pratinjau.");
  const head = new Set(Object.keys(job.rows[0]?.data ?? {})), clean = Object.fromEntries(IMPORTS[job.kind]!.fields.map((x) => [x.key, mapping[x.key] ?? ""]).filter(([, h]) => head.has(h!)));
  const checked = await checkImport(db, job.kind, job.rows, clean);
  await db.update(importJobs).set({ mapping: clean, errorRows: checked.filter((c) => c.errors.length).length, duplicateRows: checked.filter((c) => !c.errors.length && c.duplicate).length }).where(eq(importJobs.id, id));
}
/** Seluruh baris disimpan dalam satu transaksi. Satu kegagalan membatalkan semuanya. */
export async function applyImport(db: Db, who: Who, id: string, act: "submit" | "apply" | "approve" | "reject") {
  const [job] = await db.select().from(importJobs).where(eq(importJobs.id, id)).for("update");
  if (!job) throw new UserError("Impor tidak ditemukan.");
  const spec = IMPORTS[job.kind]!;
  if (act === "submit" || act === "apply") { if (job.status !== "preview" || job.makerId !== who.userId) throw new UserError("Tindakan ini hanya untuk pengunggah selama pratinjau."); if (spec.approval !== (act === "submit")) throw new UserError("Jenis data ini memerlukan alur yang berbeda."); }
  else { if (job.status !== "pending_review") throw new UserError("Impor ini tidak sedang menunggu persetujuan."); if (job.makerId === who.userId) throw new UserError("Pengunggah tidak dapat menyetujui impornya sendiri."); }
  if (act === "reject") { await db.update(importJobs).set({ status: "rejected", approverId: who.userId, finishedAt: new Date() }).where(eq(importJobs.id, id)); await audit(db, who, "import.reject", "import_jobs", id); return 0; }
  const rows = (await checkImport(db, job.kind, job.rows, job.mapping)).filter((r) => !r.errors.length && !r.duplicate);
  if (!rows.length) throw new UserError("Tidak ada baris baru yang valid untuk disimpan.");
  if (act === "submit") { await db.update(importJobs).set({ status: "pending_review" }).where(eq(importJobs.id, id)); await audit(db, who, "import.submit", "import_jobs", id, { rows: rows.length }); return rows.length; }
  if (act === "approve") await db.update(importJobs).set({ status: "approved", approverId: who.userId }).where(eq(importJobs.id, id));
  const t = (v: string | number | null | undefined) => (v == null ? null : String(v)), n = (v: string | number | null | undefined) => (v == null ? null : Number(v));
  const person = async (email: string, name: string) => {
    const [p] = await db.select().from(participants).where(and(isNull(participants.deletedAt), sql`lower(${participants.email}) = ${email}`));
    return p ?? (await db.insert(participants).values({ participantNo: await nextNumber(db, "participant"), fullName: name, email, source: "import", createdBy: who.userId }).returning())[0]!;
  };
  for (const { values: v } of rows) {
    if (job.kind === "participants") {
      const [client] = v.clientCode ? await db.select().from(corporateClients).where(eq(corporateClients.code, String(v.clientCode))) : [];
      await db.insert(participants).values({ participantNo: await nextNumber(db, "participant"), fullName: String(v.fullName), email: String(v.email), phone: t(v.phone), institution: t(v.institution) ?? client?.name, position: t(v.position), clientId: client?.id, source: "import", createdBy: who.userId });
    } else if (job.kind === "instructors") await db.insert(instructors).values({ code: String(v.code), name: String(v.name), email: t(v.email), phone: t(v.phone), expertise: t(v.expertise), createdBy: who.userId });
    else if (job.kind === "learning_histories") await db.insert(learningHistories).values({ participantId: (await person(String(v.email), "")).id, programTitle: String(v.programTitle), provider: t(v.provider) ?? "RTI Institute", completedOn: String(v.completedOn), hours: n(v.hours) ?? 0, finalScore: n(v.finalScore), outcome: "completed", source: "import" });
    else {
      const p = await person(String(v.email), String(v.recipientName));
      const [c] = await db.insert(certificates).values({ certificateNo: String(v.certificateNo), verificationToken: randomToken(32), importJobId: id, participantId: p.id, clientId: p.clientId, certificateType: "completion", recipientName: String(v.recipientName), programTitle: String(v.programTitle), heldFrom: t(v.heldFrom), heldUntil: t(v.heldUntil), hours: n(v.hours), issuerName: t(v.issuerName) ?? "RTI Institute", issuedAt: new Date(`${String(v.issuedOn)}T00:00:00+07:00`), validUntil: t(v.validUntil), status: v.validUntil && String(v.validUntil) < today() ? "expired" : "active" }).returning({ id: certificates.id, status: certificates.status });
      await db.insert(certificateEvents).values({ certificateId: c!.id, event: "imported", toStatus: c!.status, reason: `Berkas ${job.fileName}`, actorId: who.userId });
    }
  }
  await db.update(importJobs).set({ status: "imported", importedRows: rows.length, finishedAt: new Date() }).where(eq(importJobs.id, id));
  await audit(db, who, "import.apply", "import_jobs", id, { kind: job.kind, rows: rows.length, sha256: job.fileSha256 });
  return rows.length;
}
