import "server-only";
import { sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { getSetting } from "./settings";

/** Satu baris penghitung per kode dan tahun. Kunci baris menahan penerbitan serentak sampai transaksi selesai. */
export async function nextSequence(db: Db, prefix: string, year: number): Promise<number> {
  const { rows } = await db.execute<{ last_value: number }>(sql`insert into certificate_sequences(prefix, year, last_value) values (${prefix}, ${year}, 1)
    on conflict (prefix, year) do update set last_value = certificate_sequences.last_value + 1 returning last_value`);
  return rows[0]!.last_value;
}
const SERIES = { participant: "PST", registration: "REG", ticket: "TKT" } as const;
export async function nextNumber(db: Db, series: keyof typeof SERIES) {
  const year = Number(new Intl.DateTimeFormat("en", { year: "numeric", timeZone: "Asia/Jakarta" }).format(new Date()));
  return `${SERIES[series]}-${year}-${String(await nextSequence(db, `#${series}`, year)).padStart(6, "0")}`;
}
export async function nextCertificateNumber(db: Db, code: string, year: number) {
  const format = await getSetting(db, "certificate.number_format");
  return format.replace("{KODE}", code).replace("{TAHUN}", String(year)).replace("{URUT}", String(await nextSequence(db, code, year)).padStart(6, "0"));
}
