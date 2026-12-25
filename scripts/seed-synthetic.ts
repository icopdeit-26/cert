import { closeDb } from "@/db/client";
import { seedSynthetic, SYNTHETIC_PASSWORD } from "./synthetic";

const url = process.env.DATABASE_URL ?? "";
if (!/@(localhost|127\.0\.0\.1)[:/]/.test(url)) throw new Error("Data sintetis hanya boleh dimuat ke database lokal.");
seedSynthetic().then(() => console.log(`Data sintetis siap. Kata sandi seluruh akun uji: ${SYNTHETIC_PASSWORD}`)).catch((e) => { console.error(e); process.exitCode = 1; }).finally(closeDb);
