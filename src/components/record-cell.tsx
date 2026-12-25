import { Badge } from "@/components/ui";
import { fmtDateShort, fmtDateTime, fmtMoney, fmtNumber } from "@/lib/labels";
import { optionLabel, type FieldDef } from "@/lib/resources";

const STATUSLIKE = new Set(["status", "paymentStatus", "invoiceStatus", "result"]);
export function Cell({ field, value, refs }: { field: FieldDef; value: unknown; refs: Record<string, string> }) {
  if (value === null || value === undefined || value === "") return <>–</>;
  if (field.type === "ref") return <>{refs[String(value)] ?? "–"}</>;
  if (field.type === "select") return STATUSLIKE.has(field.name) ? <Badge value={String(value)} /> : <>{optionLabel(field, String(value))}</>;
  if (field.type === "boolean") return <>{value ? "Ya" : "Tidak"}</>;
  if (field.type === "money") return <>{fmtMoney(Number(value))}</>;
  if (field.type === "number") return <>{field.name === "year" ? String(value) : fmtNumber(Number(value), 1)}</>;
  if (field.type === "date") return <>{fmtDateShort(String(value))}</>;
  if (field.type === "datetime") return <>{fmtDateTime(value as Date)}</>;
  const s = String(value);
  return <>{s.length > 140 ? `${s.slice(0, 137)}…` : s}</>;
}
