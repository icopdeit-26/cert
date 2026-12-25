// Mengambil katalog 2027 dari repositori rtiinstitute. Harga tidak diimpor karena kebijakan harga dikelola situs utama.
// Pemakaian: npm run catalog:import -- <path master-catalog-2027.json> [--apply]
import { readFileSync } from "node:fs";
import { sql } from "drizzle-orm";
import { asSystem, closeDb } from "@/db/client";
import { trainingCategories, trainingPrograms } from "@/db/schema";
import { audit, SYSTEM } from "@/lib/audit";

type Source = { academies: { code: string; nameId: string; focusId?: string }[]; programs: { code: string; academyCode: string; titleId: string; days: number; whyId?: string; target?: string; taglineId?: string }[] };
async function main() {
  const [file, flag] = process.argv.slice(2);
  if (!file) throw new Error("Sebutkan path master-catalog-2027.json.");
  const source = JSON.parse(readFileSync(file, "utf8")) as Source;
  const codes = new Set(source.academies.map((a) => a.code));
  const bad = source.programs.filter((p) => !p.code || !p.titleId || !(p.days > 0) || !codes.has(p.academyCode));
  if (bad.length) throw new Error(`${bad.length} program tidak valid, contoh: ${bad[0]!.code}`);
  console.log(`${source.academies.length} kategori dan ${source.programs.length} program terbaca.`);
  if (flag !== "--apply") return console.log("Pratinjau saja. Tambahkan --apply untuk menyimpan sebagai draf.");
  await asSystem(async (db) => {
    await db.insert(trainingCategories).values(source.academies.map((a) => ({ code: a.code, name: a.nameId, description: a.focusId }))).onConflictDoNothing();
    const ids = new Map((await db.select({ id: trainingCategories.id, code: trainingCategories.code }).from(trainingCategories)).map((c) => [c.code, c.id]));
    const rows = await db.insert(trainingPrograms).values(source.programs.map((p) => ({ code: p.code, title: p.titleId, categoryId: ids.get(p.academyCode), description: [p.taglineId, p.whyId].filter(Boolean).join("\n\n"), audience: p.target, durationHours: p.days * 8, status: "draft" })))
      .onConflictDoNothing().returning({ id: sql`${trainingPrograms.id}` });
    await audit(db, SYSTEM, "catalog.import", "training_programs", null, { inserted: rows.length, read: source.programs.length });
    console.log(`${rows.length} program baru tersimpan sebagai draf; ${source.programs.length - rows.length} sudah ada.`);
  });
}
main().catch((e: Error) => { console.error(e.message); process.exitCode = 1; }).finally(closeDb);
