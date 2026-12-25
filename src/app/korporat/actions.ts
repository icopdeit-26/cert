"use server";
import { and, eq, isNull, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { asSystem } from "@/db/client";
import { participants, trainingBatches } from "@/db/schema";
import { attempt, str, type FormState } from "@/lib/action";
import { audit } from "@/lib/audit";
import { asActor, requireActor } from "@/lib/auth";
import { UserError } from "@/lib/errors";
import { nextNumber } from "@/lib/numbering";
import { openTicket } from "@/lib/tickets";
import { enroll } from "@/lib/training";
import { readTable } from "@/lib/xlsx";

const me = async () => { const a = await requireActor("corporate"); if (!a.clientId) throw new UserError("Akun ini belum terhubung dengan perusahaan."); return { ...a, cid: a.clientId }; };
type Employee = { fullName: string; email: string; phone: string | null; position: string | null };
async function add(actor: Awaited<ReturnType<typeof me>>, list: Employee[]) {
  return asSystem(async (db) => {
    let added = 0;
    const skipped: string[] = [];
    for (const e of list) {
      const [x] = await db.select({ clientId: participants.clientId }).from(participants).where(and(isNull(participants.deletedAt), sql`lower(${participants.email}) = ${e.email}`));
      // Keberadaan peserta di perusahaan lain tidak diungkap; barisnya hanya dilewati.
      if (x) { skipped.push(e.email); continue; }
      const [p] = await db.insert(participants).values({ ...e, participantNo: await nextNumber(db, "participant"), clientId: actor.cid, source: "corporate", createdBy: actor.userId }).returning({ id: participants.id });
      await audit(db, actor, "participants.create", "participants", p!.id, { source: "corporate" });
      added++;
    }
    return { added, skipped };
  }, actor.userId);
}
const valid = (e: Employee) => e.fullName.length >= 3 && e.fullName.length <= 120 && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(e.email);
export async function addEmployee(_: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await me(), e = { fullName: str(form, "fullName"), email: str(form, "email").toLowerCase(), phone: str(form, "phone") || null, position: str(form, "position") || null };
    if (!valid(e)) throw new UserError("Isi nama lengkap dan email yang valid.");
    const r = await add(actor, [e]);
    revalidatePath("/korporat", "layout");
    if (!r.added) throw new UserError("Email ini tidak dapat ditambahkan. Hubungi RTI Institute bila pegawai sudah pernah terdaftar.");
    return { ok: "Pegawai ditambahkan." };
  });
}
export async function uploadEmployees(_: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await me(), file = form.get("file");
    if (!(file instanceof File) || !file.size) throw new UserError("Pilih berkas .xlsx atau .csv.");
    const { rows } = readTable(file.name, new Uint8Array(await file.arrayBuffer()));
    if (rows.length > 1000) throw new UserError("Maksimal 1.000 pegawai per berkas.");
    const get = (d: Record<string, string>, ...names: string[]) => Object.entries(d).find(([k]) => names.includes(k.toLowerCase().trim()))?.[1]?.trim() ?? "";
    const list = rows.map((r) => ({ row: r.row, e: { fullName: get(r.data, "nama lengkap", "nama"), email: get(r.data, "email").toLowerCase(), phone: get(r.data, "telepon", "no hp") || null, position: get(r.data, "jabatan") || null } }));
    const bad = list.filter((x) => !valid(x.e));
    if (bad.length) return { error: "Tidak ada data yang disimpan karena beberapa baris belum valid.", detail: bad.slice(0, 10).map((x) => `Baris ${x.row}: nama lengkap atau email belum benar`) };
    const r = await add(actor, list.map((x) => x.e));
    revalidatePath("/korporat", "layout");
    return { ok: `${r.added} pegawai ditambahkan, ${r.skipped.length} dilewati.`, detail: r.skipped.slice(0, 10).map((s) => `${s} dilewati`) };
  });
}
export async function enrollEmployees(_: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await me(), batchId = str(form, "batchId"), ids = form.getAll("ids").map(String);
    if (!ids.length || !batchId) throw new UserError("Pilih kelas dan minimal satu pegawai.");
    // Kepemilikan diperiksa lewat Row Level Security perusahaan sebelum pendaftaran dijalankan sistem.
    const own = await asActor(actor, async (db) => ({ people: (await db.select({ id: participants.id }).from(participants).where(sql`${participants.id} in ${ids}`)).length, batch: (await db.select({ id: trainingBatches.id }).from(trainingBatches).where(and(eq(trainingBatches.id, batchId), or(eq(trainingBatches.clientId, actor.cid), eq(trainingBatches.registrationOpen, true)))))[0] }));
    if (own.people !== new Set(ids).size || !own.batch) throw new UserError("Pilihan tidak valid.");
    const rows = await asSystem(async (db) => { const out = []; for (const participantId of new Set(ids)) out.push(await enroll(db, actor, { batchId, participantId, channel: "corporate", clientId: actor.cid })); return out; }, actor.userId);
    revalidatePath("/korporat", "layout");
    const wait = rows.filter((r) => r.status === "waitlisted").length;
    return { ok: `${rows.length} pegawai didaftarkan${wait ? `, ${wait} di antaranya masuk daftar tunggu` : ""}.` };
  });
}
export async function corporateTicket(_: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => { const actor = await me(); const t = await asSystem((db) => openTicket(db, actor, { kind: str(form, "kind"), subject: str(form, "subject"), description: str(form, "description"), clientId: actor.cid }), actor.userId); revalidatePath("/korporat/layanan"); return { ok: `Permintaan terkirim dengan nomor ${t.no}.` }; });
}
