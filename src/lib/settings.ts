import "server-only";
import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { systemSettings } from "@/db/schema";

export const POLICY_VERSION = "2026-12";
export const SETTINGS = {
  "issuer.name": { default: "RTI Institute — PT Riset Teknologi Indonesia", label: "Nama penerbit pada sertifikat baru" },
  "certificate.number_format": { default: "RTI/{KODE}/{TAHUN}/{URUT}", label: "Format nomor sertifikat. Wajib memuat {KODE}, {TAHUN}, dan {URUT}" },
  "verification.name_display": { default: "full", label: "Nama pada halaman verifikasi: full (lengkap) atau masked (disamarkan)" },
  "privacy.contact": { default: "Hubungi RTI Institute melalui halaman kontak di rtiinstitute.id", label: "Kontak privasi yang ditampilkan ke publik" },
} as const;
export type SettingKey = keyof typeof SETTINGS;
export async function getSetting(db: Db, key: SettingKey): Promise<string> {
  const [row] = await db.select({ value: systemSettings.value }).from(systemSettings).where(eq(systemSettings.key, key));
  return typeof row?.value === "string" ? row.value : SETTINGS[key].default;
}
export function settingProblem(key: SettingKey, value: string): string | null {
  if (!value.trim()) return "Nilai tidak boleh kosong.";
  if (key === "certificate.number_format" && !["{KODE}", "{TAHUN}", "{URUT}"].every((p) => value.split(p).length === 2)) return "Format wajib memuat {KODE}, {TAHUN}, dan {URUT} masing-masing satu kali.";
  if (key === "certificate.number_format" && !/^[A-Z0-9/.{}_-]{10,60}$/.test(value)) return "Format hanya boleh memakai huruf besar, angka, garis miring, titik, dan tanda hubung.";
  if (key === "verification.name_display" && !["full", "masked"].includes(value)) return "Isi full atau masked.";
  return null;
}
