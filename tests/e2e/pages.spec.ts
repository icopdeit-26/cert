import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { as } from "./helpers";

const SIZES = { ponsel: { width: 375, height: 812 }, tablet: { width: 820, height: 1180 }, desktop: { width: 1366, height: 850 } };
const DATA = ["programs", "categories", "syllabuses", "frameworks", "competencies", "program-competencies", "materials", "plans", "batches", "sessions", "venues", "clients", "contacts", "participants", "instructors", "availability", "instructor-competencies", "assessors", "schemes", "rules", "exams", "assessment-templates", "cpd", "units", "references"];
const ROUTES: Record<string, string[]> = {
  "": ["/", "/verify", `/verify/${"B".repeat(43)}`, "/pelatihan", "/privasi", "/masuk", "/daftar", "/lupa-sandi", "/atur-sandi/x", "/tidak-ada"],
  manajer: ["/app", "/app/kalender", "/app/laporan", "/app/sertifikat", "/app/tiket", "/app/akun", "/app/data/uat", "/app/data/gates", "/app/data/organizations", ...["question-banks", "questions"].concat(DATA).flatMap((r) => [`/app/data/${r}`, `/app/data/${r}/baru`])],
  maker: ["/app", "/app/impor", "/app/antrean", "/app/sertifikasi", "/app/data/notification-templates"], checker: ["/app/sertifikasi", "/app/sertifikasi?tahap=issued", "/app/template", "/app/template/baru"],
  superadmin: ["/app", "/app/pengguna", "/app/pengguna/baru", "/app/audit", "/app/audit?bagian=keamanan", "/app/pengaturan", "/app/data/integrations", "/app/data/privacy", "/app/data/backups"], keuangan: ["/app", "/app/data/commercial", "/app/data/commercial/baru"], instruktur: ["/app", "/app/data/batches"], eksekutif: ["/app", "/app/laporan?laporan=efektivitas"],
  peserta2: ["/portal", "/portal/pelatihan", "/portal/sertifikat", "/portal/paspor", "/portal/layanan", "/portal/profil", "/portal/akun"], "korporat-b": ["/korporat", "/korporat/pegawai", "/korporat/pelatihan", "/korporat/sertifikat", "/korporat/layanan", "/korporat/akun"],
};
const LINKS = { manajer: [["/app/data/batches", "/app/kelas/"], ["/app/data/participants", "/app/peserta/"], ["/app/sertifikat", "/app/sertifikat/"], ["/app/data/programs", "/app/data/programs/"]], checker: [["/app/template", "/app/template/"]], superadmin: [["/app/pengguna", "/app/pengguna/"]], peserta2: [["/portal/pelatihan", "/portal/pelatihan/"]] } as Record<string, [string, string][]>;

async function inspect(page: Page, url: string, size: string, deep: boolean, faults: string[]) {
  const r = await page.goto(url);
  if (!r || (r.status() >= 400 && url !== "/tidak-ada")) faults.push(`${url}: HTTP ${r?.status()}`);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (wide > 1) faults.push(`${url} (${size}): melebar ${wide}px`);
  if ((await page.locator("h1").count()) !== 1) faults.push(`${url}: jumlah h1 ${await page.locator("h1").count()}`);
  if (!deep) return;
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  for (const v of axe.violations) faults.push(`${url} (${size}): ${v.id} — ${v.nodes.slice(0, 2).map((n) => `${n.target.join(" ")} ${n.any[0]?.message ?? ""}`).join(" | ")}`);
}
for (const key of Object.keys(ROUTES)) test(`halaman ${key || "publik"} pada tiga ukuran layar`, async ({ browser }) => {
  test.setTimeout(400_000);
  const { page, problems } = key ? await as(browser, key) : { page: await (await browser.newContext({ baseURL: "http://localhost:3000" })).newPage(), problems: [] as string[] }, faults: string[] = [], urls = [...ROUTES[key]!];
  for (const [list, prefix] of LINKS[key] ?? []) { await page.goto(list); const href = await page.locator(`main a[href^="${prefix}"]:not([href$="/baru"])`).first().getAttribute("href"); expect(href, list).toBeTruthy(); urls.push(href!); if (prefix === "/app/kelas/") for (const b of ["peserta", "kehadiran", "nilai", "evaluasi", "sertifikat"]) urls.push(`${href}?bagian=${b}`); }
  for (const [size, viewport] of Object.entries(SIZES)) { await page.setViewportSize(viewport); for (const url of urls) await inspect(page, url, size, size !== "tablet", faults); }
  expect([...new Set(faults)]).toEqual([]); expect(problems).toEqual([]);
});
