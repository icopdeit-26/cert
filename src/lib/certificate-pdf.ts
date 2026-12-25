import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import PDFDocument from "pdfkit";
import { create as createQr } from "qrcode";
import type { TemplateDesign } from "@/db/schema";
import { fmtDate, fmtNumber, fmtRange } from "./labels";

export type CertificateContent = {
  certificateNo: string; recipientName: string; programTitle: string; heldFrom: string | null; heldUntil: string | null; hours: number | null; issuedAt: Date; validUntil: string | null;
  issuerName: string; verifyUrl: string; certificateId: string; templateLabel: string; competencies: string[]; partnerLogo?: Buffer | null; draft?: boolean;
};
const asset = (...p: string[]) => path.join(process.cwd(), "assets", ...p);
const cache = new Map<string, Buffer>();
const load = (p: string) => cache.get(p) ?? cache.set(p, readFileSync(p)).get(p)!;

const COPY = {
  id: { held: "Pelaksanaan", hours: "Durasi", hoursUnit: "jam pelatihan", number: "Nomor sertifikat", issued: "Diterbitkan", valid: "Berlaku sampai", forever: "Tanpa batas waktu", verify: "Pindai untuk memeriksa keaslian", competencies: "Kompetensi", draft: "CONTOH",
    note: "Keaslian diperiksa melalui QR Code. Dokumen ini tidak memuat tanda tangan elektronik tersertifikasi." },
  en: { held: "Held on", hours: "Duration", hoursUnit: "training hours", number: "Certificate number", issued: "Issued on", valid: "Valid until", forever: "No expiry", verify: "Scan to verify authenticity", competencies: "Competencies", draft: "SAMPLE",
    note: "Authenticity is checked through the QR Code. This document does not carry a certified electronic signature." },
};
const locale = { id: "id-ID", en: "en-GB" };

export async function renderCertificate(c: CertificateContent, d: TemplateDesign): Promise<Buffer> {
  const wide = d.orientation === "landscape";
  const [W, H] = wide ? [841.89, 595.28] : [595.28, 841.89];
  const t = COPY[d.language];
  const doc = new PDFDocument({ size: [W, H], margin: 0, pdfVersion: "1.7", lang: d.language === "id" ? "id-ID" : "en-GB", displayTitle: true, compress: true,
    info: { Title: `${d.heading} — ${c.recipientName}`, Author: c.issuerName, Subject: c.certificateNo, Keywords: `${c.certificateId}; ${c.templateLabel}`, Creator: "RTI CERT", Producer: "RTI CERT", CreationDate: c.issuedAt } });
  const chunks: Buffer[] = [];
  const finished = new Promise<Buffer>((resolve, reject) => { doc.on("data", (b: Buffer) => chunks.push(b)); doc.on("end", () => resolve(Buffer.concat(chunks))); doc.on("error", reject); });
  for (const [name, file] of [["serif", "Fraunces-SemiBold"], ["serif-r", "Fraunces-Regular"], ["sans", "PlusJakartaSans-Regular"], ["bold", "PlusJakartaSans-SemiBold"]] as const) doc.registerFont(name, load(asset("fonts", `${file}.ttf`)));

  const hexagon = (cx: number, cy: number, r: number) => doc.polygon(...Array.from({ length: 6 }, (_, i): [number, number] => [cx + r * Math.sin((i * Math.PI) / 3), cy - r * Math.cos((i * Math.PI) / 3)]));
  const fit = (text: string, font: string, size: number, min: number, width: number, maxLines: number) => {
    let s = size;
    for (; s > min; s -= 0.5) { doc.font(font).fontSize(s); if (maxLines === 1 ? doc.widthOfString(text) <= width : doc.heightOfString(text, { width }) <= s * 1.32 * maxLines) break; }
    return s;
  };

  // Bidang: lengkung navy di sisi kanan, sapuan warna logo di tepinya, dan heksagon tipis sebagai latar.
  if (d.showWatermark) { doc.save().opacity(0.055).lineWidth(26).strokeColor(d.accent); hexagon(wide ? W * 0.36 : W * 0.5, H * 0.52, wide ? 205 : 230).stroke(); doc.lineWidth(9); hexagon(wide ? W * 0.36 : W * 0.5, H * 0.52, wide ? 150 : 170).stroke(); doc.restore(); }
  const band = (offset: number) => (wide ? doc.moveTo(W, 0).lineTo(W - 172 - offset, 0).bezierCurveTo(W - 120 - offset, H * 0.3, W - 232 - offset, H * 0.62, W - 150 - offset, H).lineTo(W, H).closePath()
    : doc.moveTo(0, H).lineTo(0, H - 158 - offset).bezierCurveTo(W * 0.3, H - 108 - offset, W * 0.62, H - 212 - offset, W, H - 138 - offset).lineTo(W, H).closePath());
  const glow = wide ? doc.linearGradient(W, 0, W, H) : doc.linearGradient(0, H, W, H);
  glow.stop(0, "#fbd306").stop(0.5, d.accent).stop(1, "#f9570a");
  band(9).fill(glow);
  band(0).fill(d.ink);

  const L = wide ? 56 : 52;
  const width = wide ? W - 172 - 56 - 62 : W - 104;
  let y = wide ? 42 : 48;
  doc.image(load(asset("brand", "rti-emblem.png")), L, y, { height: 54 });
  doc.font("serif").fontSize(17).fillColor(d.ink).text("RTI Institute", L + 56, y + 9, { lineBreak: false });
  doc.font("sans").fontSize(8.6).fillColor("#51607a").text("PT Riset Teknologi Indonesia", L + 56, y + 31, { lineBreak: false });
  if (c.partnerLogo) doc.image(c.partnerLogo, L + width - 130, y, { fit: [130, 50], align: "right", valign: "center" });

  y += wide ? 82 : 104;
  doc.font("serif").fillColor(d.ink).fontSize(fit(d.heading, "serif", wide ? 33 : 35, 20, width, 1)).text(d.heading, L, y, { width });
  y = doc.y + (wide ? 10 : 20);
  doc.font("sans").fontSize(11).fillColor("#51607a").text(d.preamble, L, y, { width });
  y = doc.y + 4;
  doc.font("serif-r").fontSize(fit(c.recipientName, "serif-r", wide ? 40 : 38, 17, width, 1)).fillColor(d.ink).text(c.recipientName, L, y, { width, lineBreak: false });
  y = doc.y + 9;
  doc.moveTo(L, y).lineTo(L + 74, y).lineWidth(2.4).strokeColor(d.accent).stroke();
  y += 13;
  doc.font("sans").fontSize(11).fillColor("#51607a").text(d.statement, L, y, { width, lineGap: 2 });
  y = doc.y + 5;
  doc.font("bold").fontSize(fit(c.programTitle, "bold", 17, 11, width, 2)).fillColor(d.ink).text(c.programTitle, L, y, { width, lineGap: 1 });
  if (c.competencies.length) { y = doc.y + 6; doc.font("sans").fontSize(8.8).fillColor("#51607a").text(`${t.competencies}: ${c.competencies.join("; ")}`, L, y, { width, height: 25, ellipsis: true }); }

  const date = (v: string | Date) => fmtDate(v, locale[d.language]);
  const facts: [string, string][] = [];
  if (c.heldFrom) facts.push([t.held, fmtRange(c.heldFrom, c.heldUntil, locale[d.language])]);
  if (d.showHours && c.hours) facts.push([t.hours, `${fmtNumber(c.hours, 1)} ${t.hoursUnit}`]);
  facts.push([t.issued, date(c.issuedAt)], [t.valid, c.validUntil ? date(c.validUntil) : t.forever]);
  const factY = Math.max(doc.y + 18, wide ? H - 204 : H - 392);
  const perRow = wide ? 4 : 2;
  const cell = width / perRow;
  facts.forEach(([k, v], i) => {
    const x = L + (i % perRow) * cell, fy = factY + Math.floor(i / perRow) * 44;
    doc.font("sans").fontSize(8).fillColor("#51607a").text(k, x, fy, { width: cell - 10, lineBreak: false });
    doc.font("bold").fontSize(9.4).fillColor(d.ink).text(v, x, fy + 11, { width: cell - 10, height: 25 });
  });

  const signY = wide ? H - 92 : H - 236;
  const slots = d.signatories.slice(0, 3);
  slots.forEach((sig, i) => {
    const w = width / Math.max(slots.length, wide ? 3 : 2), x = L + i * w;
    doc.moveTo(x, signY).lineTo(x + w - 22, signY).lineWidth(0.7).strokeColor("#93a1b5").stroke();
    doc.font("bold").fontSize(fit(sig.name, "bold", 10, 7, w - 22, 1)).fillColor(d.ink).text(sig.name, x, signY + 7, { width: w - 22, lineBreak: false });
    doc.font("sans").fontSize(8.4).fillColor("#51607a").text(sig.title, x, signY + 21, { width: w - 22, height: 22 });
  });
  doc.font("sans").fontSize(7.2).fillColor("#51607a").text(`${d.footer ? `${d.footer} ` : ""}${t.note}`, L, wide ? H - 38 : H - 186, { width: wide ? width : width, height: 18 });

  // QR digambar sebagai vektor agar tetap tajam saat dicetak.
  const qr = createQr(c.verifyUrl, { errorCorrectionLevel: "Q" }).modules;
  const size = wide ? 92 : 84;
  const qx = wide ? W - 118 : L, qy = wide ? H - 196 : H - 112;
  doc.roundedRect(qx - 8, qy - 8, size + 16, size + 16, 8).fill("#ffffff");
  const m = size / qr.size;
  for (let r = 0; r < qr.size; r++) for (let q = 0; q < qr.size; q++) if (qr.get(r, q)) doc.rect(qx + q * m, qy + r * m, m + 0.05, m + 0.05);
  doc.fill("#000000");
  const cx = wide ? W - 132 : L + size + 24, cw = wide ? 120 : W - L * 2 - size - 24;
  const cy = wide ? qy + size + 18 : qy + 6;
  const al = wide ? "center" : "left";
  doc.font("sans").fontSize(7.6).fillColor("#d5deea").text(t.verify, cx, cy, { width: cw, align: al });
  doc.font("bold").fontSize(fit(c.certificateNo, "bold", 9.6, 6, cw, 1)).fillColor("#ffffff").text(c.certificateNo, cx, doc.y + 6, { width: cw, align: al, link: c.verifyUrl });
  doc.font("sans").fontSize(6.8).fillColor("#d5deea").text(new URL(c.verifyUrl).host + "/verify", cx, doc.y + 3, { width: cw, align: al });

  if (c.draft) { doc.save().rotate(-24, { origin: [W / 2, H / 2] }).opacity(0.16).font("bold").fontSize(120).fillColor("#a4262c").text(t.draft, 0, H / 2 - 70, { width: W, align: "center" }).restore(); }
  doc.end();
  return finished;
}

export const DEFAULT_DESIGNS: Record<string, Pick<TemplateDesign, "heading" | "preamble" | "statement">> = {
  attendance: { heading: "Sertifikat Kehadiran", preamble: "Diberikan kepada", statement: "atas kehadirannya pada kegiatan" },
  completion: { heading: "Sertifikat Penyelesaian Pelatihan", preamble: "Diberikan kepada", statement: "yang telah menyelesaikan seluruh persyaratan pelatihan" },
  passing: { heading: "Sertifikat Kelulusan", preamble: "Diberikan kepada", statement: "yang telah mengikuti pelatihan dan dinyatakan lulus ujian" },
  competency: { heading: "Sertifikat Kompetensi", preamble: "Dengan ini menyatakan bahwa", statement: "telah dinyatakan kompeten melalui asesmen pada bidang" },
};
export const baseDesign = (type: string): TemplateDesign => ({ orientation: "landscape", language: "id", accent: "#f59a0b", ink: "#0b1f3a", ...DEFAULT_DESIGNS[type in DEFAULT_DESIGNS ? type : "completion"]!, footer: "", signatories: [], showHours: true, showWatermark: true, partnerLogoFileId: null });
