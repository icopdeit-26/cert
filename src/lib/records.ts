import "server-only";
import { and, asc, count, desc, eq, getTableColumns, ilike, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import type { Db } from "@/db/client";
import { files } from "@/db/schema";
import { audit } from "./audit";
import { can, type Actor } from "./auth";
import { sha256 } from "./crypto";
import { UserError } from "./errors";
import { fromLocal } from "./labels";
import { REF_ONLY, RESOURCES, type FieldDef, type ResourceDef } from "./resources";

export type Row = Record<string, unknown> & { id: string };
const column = (table: PgTable, name: string): PgColumn => {
  const c = (getTableColumns(table) as Record<string, PgColumn>)[name];
  if (!c) throw new Error(`Kolom ${name} tidak ada.`);
  return c;
};
export const visibleFields = (def: ResourceDef, actor: Actor) => def.fields.filter((f) => !f.restricted || can(actor, f.restricted));
const lookup = (key: string) => RESOURCES[key] ?? REF_ONLY[key]!;
const isId = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

export async function listRecords(db: Db, actor: Actor, key: string, opts: { q?: string; page?: number; size?: number; where?: Record<string, string | undefined> }) {
  const def = RESOURCES[key]!;
  const t = def.table;
  const conditions: (SQL | undefined)[] = [isNull(column(t, "deletedAt"))];
  if (opts.q && def.search.length) conditions.push(or(...def.search.map((c) => ilike(column(t, c), `%${opts.q!.replace(/[%_\\]/g, "\\$&")}%`))));
  for (const [name, value] of Object.entries(opts.where ?? {})) {
    const field = def.fields.find((f) => f.name === name);
    if (value && field && (field.type !== "ref" || isId(value))) conditions.push(eq(column(t, name), value));
  }
  const where = and(...conditions);
  const size = opts.size ?? 25;
  const order = def.sort[1] === "asc" ? asc(column(t, def.sort[0])) : desc(column(t, def.sort[0]));
  const rows = (await db.select().from(t).where(where).orderBy(order, asc(column(t, "id"))).limit(size).offset(((opts.page ?? 1) - 1) * size)) as Row[];
  const [total] = await db.select({ n: count() }).from(t).where(where);
  return { rows: rows.map((r) => strip(r, def, actor)), total: total!.n };
}
/** Kolom terbatas dibuang di server, jadi tidak pernah sampai ke peramban. */
function strip(row: Row, def: ResourceDef, actor: Actor): Row {
  const hidden = def.fields.filter((f) => f.restricted && !can(actor, f.restricted));
  if (!hidden.length) return row;
  const copy = { ...row };
  for (const f of hidden) delete copy[f.name];
  return copy;
}
export async function getRecord(db: Db, actor: Actor, key: string, id: string): Promise<Row | null> {
  const def = RESOURCES[key]!;
  if (!isId(id)) return null;
  const [row] = (await db.select().from(def.table).where(and(eq(column(def.table, "id"), id), isNull(column(def.table, "deletedAt"))))) as Row[];
  return row ? strip(row, def, actor) : null;
}
export async function refLabels(db: Db, def: ResourceDef, rows: Row[], fields: FieldDef[]) {
  const out: Record<string, string> = {};
  for (const f of fields.filter((x) => x.type === "ref")) {
    const ids = [...new Set(rows.map((r) => r[f.name]).filter((v): v is string => typeof v === "string"))];
    if (!ids.length) continue;
    const target = lookup(f.ref!);
    const found = await db.select({ id: column(target.table, "id"), label: column(target.table, target.labelField) }).from(target.table).where(inArray(column(target.table, "id"), ids));
    for (const r of found) out[r.id as string] = String(r.label);
  }
  return out;
}
export async function refOptions(db: Db, key: string): Promise<[string, string][]> {
  const t = lookup(key);
  const cols = getTableColumns(t.table) as Record<string, PgColumn>;
  const filters: (SQL | undefined)[] = [isNull(column(t.table, "deletedAt"))];
  if (key === "staff") filters.push(isNull(column(t.table, "participantId")), isNull(column(t.table, "clientId")));
  const extra = cols.code ?? cols.participantNo;
  const rows = await db.select({ id: column(t.table, "id"), label: column(t.table, t.labelField), ...(extra ? { code: extra } : {}) }).from(t.table).where(and(...filters)).orderBy(asc(column(t.table, t.labelField))).limit(1000);
  return rows.map((r) => [r.id as string, "code" in r && r.code ? `${String(r.label)} (${String(r.code)})` : String(r.label)]);
}

const SIGNATURES: [string, (b: Buffer) => boolean, string][] = [
  ["application/pdf", (b) => b.subarray(0, 5).toString() === "%PDF-", "pdf"], ["image/png", (b) => b.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")), "png"],
  ["image/jpeg", (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff, "jpg|jpeg"], ["application/zip", (b) => b.subarray(0, 4).equals(Buffer.from("504b0304", "hex")), "docx|pptx|xlsx"],
];
/** Jenis berkas ditentukan dari isi, bukan dari nama atau tipe yang dikirim peramban. */
export async function storeFile(db: Db, actor: Actor, file: File, allow = ["application/pdf", "image/png", "image/jpeg", "application/zip"]) {
  if (file.size > 8 * 1024 * 1024) throw new UserError("Ukuran berkas maksimal 8 MB.");
  const content = Buffer.from(await file.arrayBuffer());
  const kind = SIGNATURES.find(([, test]) => test(content));
  const ext = file.name.split(".").at(-1)?.toLowerCase() ?? "";
  if (!kind || !allow.includes(kind[0]) || !kind[2].split("|").includes(ext)) throw new UserError("Jenis berkas tidak didukung atau isinya tidak sesuai dengan namanya.");
  const [row] = await db.insert(files).values({ name: file.name.replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(-120), mime: kind[0], size: content.length, sha256: sha256(content), content, createdBy: actor.userId }).returning({ id: files.id });
  return row!.id;
}

async function readValue(db: Db, actor: Actor, f: FieldDef, form: FormData): Promise<unknown> {
  if (f.type === "boolean") return form.get(f.name) === "on";
  if (f.type === "file") {
    const upload = form.get(f.name);
    return upload instanceof File && upload.size > 0 ? storeFile(db, actor, upload) : undefined;
  }
  const raw = String(form.get(f.name) ?? "").trim();
  if (!raw) {
    if (f.required) throw new UserError(`${f.label} wajib diisi.`);
    return f.initial !== undefined && ["number", "money"].includes(f.type) ? f.initial : null;
  }
  if (raw.length > (f.max && f.type === "text" ? f.max : f.type === "textarea" ? 8000 : 500)) throw new UserError(`${f.label} terlalu panjang.`);
  if (f.pattern && !f.pattern[0].test(raw)) throw new UserError(f.pattern[1]);
  switch (f.type) {
    case "number": case "money": {
      const n = Number(f.type === "money" ? raw.replace(/\D/g, "") : raw.replace(",", "."));
      if (!Number.isFinite(n) || (f.min !== undefined && n < f.min) || (f.max !== undefined && n > f.max)) throw new UserError(`${f.label} harus berupa angka${f.min !== undefined ? ` minimal ${f.min}` : ""}${f.max !== undefined ? ` dan maksimal ${f.max}` : ""}.`);
      return n;
    }
    case "date": if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || Number.isNaN(Date.parse(raw))) throw new UserError(`${f.label} bukan tanggal yang valid.`); return raw;
    case "datetime": { const d = fromLocal(raw); if (Number.isNaN(d.getTime())) throw new UserError(`${f.label} bukan waktu yang valid.`); return d; }
    case "select": if (!f.options!.includes(raw)) throw new UserError(`Pilihan ${f.label.toLowerCase()} tidak dikenal.`); return raw;
    case "ref": if (!isId(raw)) throw new UserError(`${f.label} tidak valid.`); return raw;
    case "email": if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(raw)) throw new UserError(`${f.label} tidak valid.`); return raw.toLowerCase();
    case "url": if (!/^https:\/\//.test(raw) || !URL.canParse(raw)) throw new UserError(`${f.label} harus berupa alamat https.`); return raw;
    default: return raw;
  }
}
export async function saveRecord(db: Db, actor: Actor, key: string, id: string | null, form: FormData, extra: Record<string, unknown> = {}, verify?: (values: Record<string, unknown>) => Promise<void>): Promise<string> {
  const def = RESOURCES[key]!;
  const values: Record<string, unknown> = {};
  for (const f of visibleFields(def, actor)) {
    const v = await readValue(db, actor, f, form);
    if (v !== undefined) values[f.name] = v;
  }
  const problem = def.check?.(Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v instanceof Date ? v.toISOString() : v])));
  if (problem) throw new UserError(problem);
  await verify?.(values);
  const t = def.table;
  if (!id) {
    const [row] = (await db.insert(t).values({ ...values, ...extra, createdBy: actor.userId } as never).returning()) as Row[];
    await audit(db, actor, `${key}.create`, key, row!.id, { label: String(row![def.labelField] ?? "").slice(0, 120) });
    return row!.id;
  }
  const version = Number(form.get("version"));
  const before = await getRecord(db, actor, key, id);
  if (!before) throw new UserError("Data tidak ditemukan.");
  const updated = await db.update(t).set({ ...values, ...extra, version: sql`${column(t, "version")} + 1`, updatedAt: new Date() } as never).where(and(eq(column(t, "id"), id), eq(column(t, "version"), version), isNull(column(t, "deletedAt")))).returning({ id: column(t, "id") });
  if (!updated.length) throw new UserError("Data ini baru saja diubah orang lain. Muat ulang halaman sebelum menyimpan.");
  const norm = (v: unknown) => (v instanceof Date ? v.toISOString() : v ?? null);
  await audit(db, actor, `${key}.update`, key, id, { changed: Object.keys(values).filter((k) => norm(values[k]) !== norm(before[k])) });
  return id;
}
export async function archiveRecord(db: Db, actor: Actor, key: string, id: string) {
  const def = RESOURCES[key]!;
  if (def.noArchive) throw new UserError("Data ini tidak dapat diarsipkan.");
  const t = def.table;
  const done = await db.update(t).set({ deletedAt: new Date(), version: sql`${column(t, "version")} + 1` } as never).where(and(eq(column(t, "id"), id), isNull(column(t, "deletedAt")))).returning({ id: column(t, "id") });
  if (!done.length) throw new UserError("Data tidak ditemukan.");
  await audit(db, actor, `${key}.archive`, key, id);
}
