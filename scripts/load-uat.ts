// Memuat skenario UAT ke aplikasi. Hasil yang sudah diisi penguji tidak ditimpa.
import { readFileSync } from "node:fs";
import { asSystem, closeDb } from "@/db/client";
import { uatTestCases } from "@/db/schema";

type Row = { code: string; module: string; scenario: string; expected: string; evidence: string };
const rows = JSON.parse(readFileSync("docs/uat/skenario.json", "utf8")) as Row[];
asSystem((db) => db.insert(uatTestCases).values(rows.map(({ evidence: _e, ...r }) => ({ ...r, result: "not_run" }))).onConflictDoNothing().returning({ id: uatTestCases.id })).then((r) => console.log(`${r.length} skenario baru dimuat dengan status belum diuji.`)).finally(closeDb);
