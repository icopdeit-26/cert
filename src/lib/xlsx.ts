import "server-only";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { UserError } from "./errors";

export type SheetCell = string | number | null | undefined;
// Karakter kontrol tidak sah di XML dan dapat merusak berkas.
const esc = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const unesc = (s: string) => s.replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d))).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const col = (i: number): string => (i >= 26 ? col(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));

/** Teks selalu ditulis sebagai string, jadi isi yang diawali tanda sama dengan tidak dijalankan sebagai rumus. */
export function writeXlsx(sheets: { name: string; head: string[]; rows: SheetCell[][] }[]): Uint8Array {
  const files: Record<string, Uint8Array> = {};
  const add = (p: string, x: string) => { files[p] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${x}`); };
  const NS = "http://schemas.openxmlformats.org";
  add("[Content_Types].xml", `<Types xmlns="${NS}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`);
  add("_rels/.rels", `<Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  add("xl/workbook.xml", `<workbook xmlns="${NS}/spreadsheetml/2006/main" xmlns:r="${NS}/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name.replace(/[\\/?*[\]:]/g, " ").slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`);
  add("xl/_rels/workbook.xml.rels", `<Relationships xmlns="${NS}/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${NS}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="${NS}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  add("xl/styles.xml", `<styleSheet xmlns="${NS}/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0B1F3A"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf xfId="0"/><xf xfId="0" fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);
  sheets.forEach((s, i) => {
    const cell = (v: SheetCell, r: number, c: number, style: number) => (v === null || v === undefined || v === "" ? "" : typeof v === "number" && Number.isFinite(v) ? `<c r="${col(c)}${r}" s="${style}"><v>${v}</v></c>` : `<c r="${col(c)}${r}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${esc(String(v)).slice(0, 32_000)}</t></is></c>`);
    const widths = s.head.map((h, c) => Math.min(60, Math.max(h.length + 3, ...s.rows.slice(0, 200).map((r) => String(r[c] ?? "").length + 2))));
    add(`xl/worksheets/sheet${i + 1}.xml`, `<worksheet xmlns="${NS}/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w, c) => `<col min="${c + 1}" max="${c + 1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData><row r="1">${s.head.map((h, c) => cell(h, 1, c, 1)).join("")}</row>${s.rows.map((r, n) => `<row r="${n + 2}">${r.map((v, c) => cell(v, n + 2, c, 2)).join("")}</row>`).join("")}</sheetData>${s.rows.length ? `<autoFilter ref="A1:${col(s.head.length - 1)}${s.rows.length + 1}"/>` : ""}</worksheet>`);
  });
  return zipSync(files);
}

const MAX_ROWS = 5000;
function readXlsx(bytes: Uint8Array): string[][] {
  let parts: Record<string, Uint8Array>;
  try {
    // Ukuran asli dibatasi sebelum dibuka agar arsip kecil tidak mengembang menjadi sangat besar.
    parts = unzipSync(bytes, { filter: (f) => { if (!/^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/.test(f.name)) return false; if (f.originalSize > 40_000_000) throw new Error("besar"); return true; } });
  } catch { throw new UserError("Berkas Excel tidak dapat dibaca atau terlalu besar. Simpan ulang sebagai .xlsx."); }
  const name = Object.keys(parts).filter((n) => n.startsWith("xl/worksheets/")).sort((a, b) => a.length - b.length || a.localeCompare(b))[0];
  if (!name) throw new UserError("Berkas tidak memiliki lembar kerja.");
  const texts = (x: string) => unesc([...x.matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map((m) => m[1]).join(""));
  const shared = parts["xl/sharedStrings.xml"] ? [...strFromU8(parts["xl/sharedStrings.xml"]).matchAll(/<(?:\w+:)?si>([\s\S]*?)<\/(?:\w+:)?si>/g)].map((m) => texts(m[1]!)) : [];
  const rows: string[][] = [];
  for (const r of strFromU8(parts[name]!).matchAll(/<(?:\w+:)?row\b[^>]*?>([\s\S]*?)<\/(?:\w+:)?row>/g)) {
    const row: string[] = [];
    for (const c of r[1]!.matchAll(/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
      const ref = /\br="([A-Z]+)\d+"/.exec(c[1]!)?.[1], type = /\bt="(\w+)"/.exec(c[1]!)?.[1], body = c[2] ?? "";
      const index = ref ? [...ref].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1 : row.length;
      if (index > 200) continue;
      const v = /<(?:\w+:)?v>([\s\S]*?)<\/(?:\w+:)?v>/.exec(body)?.[1] ?? "";
      row[index] = (type === "s" ? (shared[Number(v)] ?? "") : type === "inlineStr" ? texts(body) : unesc(v)).trim();
    }
    rows.push(Array.from(row, (x) => x ?? ""));
    if (rows.length > MAX_ROWS + 1) throw new UserError(`Maksimal ${MAX_ROWS} baris per berkas. Bagi berkas menjadi beberapa bagian.`);
  }
  return rows;
}
function readCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, ""), first = src.split(/\r?\n/, 1)[0] ?? "";
  const sep = (first.match(/;/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0) ? ";" : first.includes("\t") ? "\t" : ",";
  const rows: string[][] = [[]];
  let field = "", quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (quoted) { if (ch === '"') { if (src[i + 1] === '"') { field += '"'; i++; } else quoted = false; } else field += ch; }
    else if (ch === '"' && field === "") quoted = true;
    else if (ch === sep) { rows.at(-1)!.push(field.trim()); field = ""; }
    else if (ch === "\n") { rows.at(-1)!.push(field.trim()); field = ""; rows.push([]); if (rows.length > MAX_ROWS + 2) throw new UserError(`Maksimal ${MAX_ROWS} baris per berkas.`); }
    else if (ch !== "\r") field += ch;
  }
  if (quoted) throw new UserError("Tanda kutip pada CSV tidak ditutup.");
  if (field || rows.at(-1)!.length) rows.at(-1)!.push(field.trim());
  return rows;
}
export function readTable(name: string, bytes: Uint8Array): { head: string[]; rows: { row: number; data: Record<string, string> }[] } {
  if (bytes.length > 8 * 1024 * 1024) throw new UserError("Ukuran berkas maksimal 8 MB.");
  let raw: string[][];
  if (/\.xlsx$/i.test(name) && bytes[0] === 0x50 && bytes[1] === 0x4b) raw = readXlsx(bytes);
  else if (/\.csv$/i.test(name) && !bytes.subarray(0, 4000).includes(0)) raw = readCsv(new TextDecoder("utf-8").decode(bytes));
  else throw new UserError("Unggah berkas .xlsx atau .csv.");
  const head = (raw[0] ?? []).map((h) => h.trim());
  if (!head.some(Boolean)) throw new UserError("Baris pertama harus berisi judul kolom.");
  const named = head.filter(Boolean);
  if (new Set(named).size !== named.length) throw new UserError("Ada judul kolom yang sama. Beri nama berbeda untuk setiap kolom.");
  const rows = raw.slice(1).map((r, i) => ({ row: i + 2, data: Object.fromEntries(head.map((h, c) => [h, r[c] ?? ""] as const).filter(([h]) => h)) })).filter((r) => Object.values(r.data).some(Boolean));
  if (!rows.length) throw new UserError("Berkas tidak memiliki baris data.");
  return { head: named, rows };
}
