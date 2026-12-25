// Membuat akun Super Administrator pertama. Kata sandi dibuat sendiri oleh pemilik akun lewat tautan sekali pakai.
import { asSystem, closeDb } from "@/db/client";
import { env } from "@/lib/env";
import { provisionAdmin } from "@/lib/startup";

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase(), name = process.env.ADMIN_NAME?.trim();
  if (!email || !name) throw new Error("Isi ADMIN_EMAIL dan ADMIN_NAME.");
  const token = await asSystem((db) => provisionAdmin(db, email, name));
  console.log(`Buka tautan ini dalam 72 jam untuk membuat kata sandi:\n${env.appUrl()}/atur-sandi/${token}`);
}
main().catch((e: Error) => { console.error(e.message); process.exitCode = 1; }).finally(closeDb);
