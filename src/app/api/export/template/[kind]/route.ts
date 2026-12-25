import { apiActor, deny, fileResponse } from "@/lib/http";
import { IMPORTS } from "@/lib/imports";
import { writeXlsx } from "@/lib/xlsx";

const SAMPLE = { text: "Contoh isian", email: "contoh@example.invalid", date: "2026-01-31", number: 8 };
export async function GET(_: Request, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params, spec = Object.hasOwn(IMPORTS, kind) ? IMPORTS[kind]! : null;
  const actor = await apiActor("participants.import");
  if (actor instanceof Response) return actor;
  if (!spec) return deny();
  return fileResponse(writeXlsx([{ name: "Data", head: spec.fields.map((f) => f.label), rows: [spec.fields.map((f) => SAMPLE[f.type])] }, { name: "Petunjuk", head: ["Kolom", "Wajib", "Bentuk isian"], rows: spec.fields.map((f) => [f.label, f.required ? "Ya" : "Tidak", { text: "Teks", email: "Alamat email", date: "Tanggal, HH/BB/TTTT atau TTTT-BB-HH", number: "Angka" }[f.type]]) }]), `Template ${spec.title}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
}
