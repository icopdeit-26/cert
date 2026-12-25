// Membuat dokumen yang harus selalu cocok dengan kode: ERD, kamus data, matriks izin, matriks keterlacakan, dan buku kerja UAT.
import { readFileSync, writeFileSync } from "node:fs";
import { is } from "drizzle-orm";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import * as schema from "@/db/schema";
import { PERMISSIONS, ROLES } from "@/lib/rbac";
import { writeXlsx } from "@/lib/xlsx";

const lines = (p: string) => readFileSync(p, "utf8").split("\n").filter((l) => l && !l.startsWith("#")).map((l) => l.split("|"));
const NOTE = "<!-- Dibuat oleh npm run docs. Jangan diubah langsung. -->\n\n";
const tables = (Object.values(schema) as unknown[]).filter((t): t is PgTable => is(t, PgTable)).map((t) => getTableConfig(t));

const relations = new Set<string>();
for (const t of tables) for (const f of t.foreignKeys) { const r = f.reference(); relations.add(`  ${getTableConfig(r.foreignTable).name} ||--o{ ${t.name} : "${r.columns.map((c) => c.name).join(", ")}"`); }
const dictionary = tables.map((t) => `### ${t.name}\n\n| Kolom | Tipe | Wajib | Keterangan |\n|---|---|---|---|\n${t.columns.map((c) => { const fk = t.foreignKeys.find((f) => f.reference().columns.some((x) => x.name === c.name)); return `| ${c.name} | ${c.getSQLType()} | ${c.notNull ? "Ya" : "Tidak"} | ${[c.primary && "Kunci utama", c.isUnique && "Unik", fk && `Merujuk ${getTableConfig(fk.reference().foreignTable).name}`].filter(Boolean).join(". ")} |`; }).join("\n")}`).join("\n\n");
writeFileSync("docs/generated/basis-data.md", `# ERD dan kamus data\n\n${NOTE}${tables.length} tabel. Kontrol tambahan (Row Level Security, pemicu, dan fungsi audit) ada di \`drizzle/0001_security.sql\`.\n\n## ERD\n\n\`\`\`mermaid\nerDiagram\n${[...relations].sort().join("\n")}\n\`\`\`\n\n## Kamus data\n\n${dictionary}\n`);

const roles = Object.values(ROLES);
writeFileSync("docs/generated/peran-dan-izin.md", `# Matriks peran dan izin\n\n${NOTE}| Peran | Cakupan | Tugas |\n|---|---|---|\n${roles.map((r) => `| ${r.name} | ${{ staff: "Staf", delivery: "Kelas yang ditugaskan", corporate: "Perusahaannya sendiri", participant: "Datanya sendiri" }[r.scope]} | ${r.description} |`).join("\n")}\n\nPengunjung publik hanya dapat membaca kelas publik yang terbuka dan memverifikasi satu sertifikat per token.\n\n| Izin | ${roles.slice(0, 13).map((r) => r.name).join(" | ")} |\n|---|${"---|".repeat(13)}\n${Object.entries(PERMISSIONS).map(([k, d]) => `| ${d} | ${roles.slice(0, 13).map((r) => ((r.permissions as string[]).includes(k) ? "Ya" : "")).join(" | ")} |`).join("\n")}\n`);

const EVIDENCE: Record<string, string> = { W: "tests/workflow.test.ts", S: "tests/security.test.ts", O: "tests/operations.test.ts", F: "tests/e2e/flow.spec.ts", P: "tests/e2e/pages.spec.ts", A: "tests/e2e/account.spec.ts", R: "scripts/restore-drill.sh" };
const counter = new Map<string, number>();
const uat = lines("docs/uat/skenario.txt").map(([m, scenario, expected, e]) => { const n = (counter.get(m!) ?? 0) + 1; counter.set(m!, n); return { code: `UAT-${m}-${String(n).padStart(2, "0")}`, module: m!, scenario: scenario!, expected: expected!, evidence: e ? EVIDENCE[e]! : "" }; }).sort((a, b) => a.code.localeCompare(b.code));
const modules = lines("docs/modul.txt").map(([code, name, status, where, gap]) => ({ code: code!, name: name!, status: status!, where: where!, gap: gap ?? "", total: uat.filter((u) => u.module === code).length, auto: uat.filter((u) => u.module === code && u.evidence).length }));
const S: Record<string, string> = { B: "Berfungsi", S: "Sebagian", X: "Belum" };
const auto = uat.filter((u) => u.evidence).length;
writeFileSync("docs/generated/matriks-keterlacakan.md", `# Matriks keterlacakan kebutuhan\n\n${NOTE}${modules.filter((m) => m.status === "B").length} modul berfungsi sesuai mandat dan ${modules.filter((m) => m.status === "S").length} modul berfungsi sebagian. Dari ${uat.length} skenario UAT, ${auto} sudah lulus lewat pengujian otomatis dan ${uat.length - auto} belum diuji.\n\n| Modul | Nama | Status | Lokasi | Skenario lulus otomatis | Yang belum ada |\n|---|---|---|---|---|---|\n${modules.map((m) => `| ${m.code} | ${m.name} | ${S[m.status]} | ${m.where.split(", ").map((w) => `\`${w}\``).join(", ")} | ${m.auto} dari ${m.total} | ${m.gap || "–"} |`).join("\n")}\n`);
writeFileSync("docs/uat/UAT-RTI-CERT.xlsx", writeXlsx([
  { name: "Skenario", head: ["Kode", "Modul", "Nama modul", "Skenario", "Hasil yang diharapkan", "Hasil", "Bukti", "Penguji", "Tanggal", "Catatan"], rows: uat.map((u) => [u.code, u.module, modules.find((m) => m.code === u.module)!.name, u.scenario, u.expected, u.evidence ? "Lulus otomatis" : "Belum diuji", u.evidence, null, null, null]) },
  { name: "Ringkasan modul", head: ["Modul", "Nama", "Status", "Skenario", "Lulus otomatis", "Belum diuji", "Yang belum ada"], rows: modules.map((m) => [m.code, m.name, S[m.status]!, m.total, m.auto, m.total - m.auto, m.gap]) },
]));
writeFileSync("docs/uat/skenario.json", JSON.stringify(uat, null, 1) + "\n");
console.log(`${tables.length} tabel, ${uat.length} skenario (${auto} otomatis), ${modules.length} modul.`);
