// Dipanggil cron hPanel tiap 30 menit sebagai cadangan antrean. Rahasia dibaca dari lingkungan, bukan dari argumen perintah.
const { APP_URL, CRON_SECRET } = process.env;
if (!APP_URL || !CRON_SECRET) throw new Error("APP_URL dan CRON_SECRET wajib diisi.");
const response = await fetch(`${APP_URL.replace(/\/$/, "")}/api/internal/jobs`, { method: "POST", headers: { authorization: `Bearer ${CRON_SECRET}` }, signal: AbortSignal.timeout(110_000) });
console.log(new Date().toISOString(), response.status, await response.text());
if (!response.ok) process.exitCode = 1;
