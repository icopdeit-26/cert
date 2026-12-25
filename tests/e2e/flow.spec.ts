import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { expect, test } from "@playwright/test";
import { as, confirm } from "./helpers";

test.describe.configure({ mode: "serial" });
let verifyPath = "", certificateNo = "", holder = "";

test("halaman internal menolak pengunjung tanpa akun", async ({ page, request }) => {
  for (const path of ["/app", "/app/audit", "/portal", "/korporat"]) { await page.goto(path); await expect(page).toHaveURL(/\/masuk$/); }
  expect((await request.get("/api/export/laporan/peserta")).status()).toBe(401); expect((await request.post("/api/internal/jobs")).status()).toBe(404); expect((await request.get("/api/ready")).status()).toBe(200);
  const h = (await request.get("/masuk")).headers(); expect(h["content-security-policy"]).toMatch(/script-src 'self' 'nonce-/); expect(h["content-security-policy"]).not.toContain("unsafe-inline"); expect(h["x-content-type-options"]).toBe("nosniff"); expect(h["x-powered-by"]).toBeUndefined();
});
test("kata sandi salah tidak membocorkan keberadaan akun", async ({ page }) => {
  const seen: string[] = [];
  for (const email of ["maker@uji.example.invalid", "tidakada@uji.example.invalid"]) { await page.goto("/masuk"); await page.getByLabel("Email").fill(email); await page.getByLabel("Kata sandi", { exact: true }).fill("kata-sandi-keliru"); await page.getByRole("button", { name: "Masuk", exact: true }).click(); seen.push(await page.getByRole("alert").filter({ hasText: "cocok" }).innerText()); }
  expect(seen[0]).toBe(seen[1]);
});
test("admin training: kehadiran, nilai, penutupan, dan pengajuan", async ({ browser }) => {
  const { page, problems } = await as(browser, "maker");
  await page.getByRole("link", { name: /Fondasi Keamanan Siber/ }).first().click();
  await page.getByRole("link", { name: "Kehadiran", exact: true }).click();
  for (const n of [1, 2]) {
    await page.getByRole("link", { name: new RegExp(`^Sesi ${n}`) }).click(); await expect(page.getByRole("link", { name: new RegExp(`^Sesi ${n}`) })).toHaveAttribute("aria-current", "page");
    if (n === 2) await page.getByLabel(/Kehadiran Hendra/).selectOption("absent");
    await page.getByRole("button", { name: "Simpan kehadiran" }).click(); await expect(page.getByText("Kehadiran 8 peserta tersimpan.")).toBeVisible();
    await page.getByRole("button", { name: "Validasi kehadiran" }).click(); await confirm(page, "Validasi"); await expect(page.getByRole("button", { name: "Buka validasi" })).toBeVisible();
  }
  await page.getByRole("link", { name: "Penilaian", exact: true }).click(); await expect(page.getByLabel(/^Nilai Adinda/)).toBeVisible();
  for (const input of await page.getByLabel(/^Nilai /).all()) await input.fill("88"); await page.getByLabel(/^Nilai Gita/).fill("55,5");
  await page.getByRole("button", { name: "Simpan nilai" }).click(); await expect(page.getByText("8 nilai tersimpan.")).toBeVisible();
  await page.getByRole("link", { name: "Ringkasan", exact: true }).click(); await page.getByRole("button", { name: "Tutup kelas" }).click(); await confirm(page, "Tutup kelas", "Pelatihan berlangsung sesuai agenda selama dua hari.");
  await page.getByRole("link", { name: "Sertifikat", exact: true }).click(); await expect(page.getByText("Memenuhi syarat")).toHaveCount(6); await expect(page.getByText("1 syarat belum terpenuhi")).toHaveCount(2);
  await page.getByLabel("Pilih semua").check(); await page.getByRole("button", { name: "Ajukan sertifikat" }).click(); await expect(page.getByText("6 peserta diajukan")).toBeVisible();
  await page.goto("/app/sertifikasi?tahap=pending_check"); await expect(page.getByRole("button", { name: "Teruskan ke penyetuju" })).toHaveCount(0);
  expect(problems).toEqual([]);
});
test("pemeriksa, penyetuju, dan penerbitan", async ({ browser }) => {
  const c = await as(browser, "checker"); await c.page.goto("/app/sertifikasi"); await c.page.getByLabel("Pilih semua").check(); await c.page.getByRole("button", { name: "Teruskan ke penyetuju" }).click(); await expect(c.page.getByRole("link", { name: "Persetujuan (6)" })).toBeVisible();
  const a = await as(browser, "approver"); await a.page.getByRole("link", { name: /menunggu persetujuan Anda/ }).click(); await a.page.getByLabel("Pilih semua").check();
  await a.page.getByLabel("Alasan penolakan").fill("Alasan terisi"); await a.page.getByRole("button", { name: "Setujui" }).click(); await expect(a.page.getByText("Kosongkan bila Anda ingin menyetujui")).toBeVisible(); await a.page.getByLabel("Alasan penolakan").fill(""); await a.page.getByRole("button", { name: "Setujui" }).click(); await expect(a.page.getByRole("link", { name: "Siap terbit (6)" })).toBeVisible();
  await c.page.goto("/app/sertifikasi?tahap=approved"); await c.page.getByLabel("Pilih semua").check(); await c.page.getByRole("button", { name: "Terbitkan yang dipilih" }).click(); await expect(c.page.getByRole("link", { name: "Sudah terbit (6)" })).toBeVisible();
  await c.page.goto("/app/sertifikat"); certificateNo = await c.page.getByRole("link", { name: /^RTI\/TRN\/\d{4}\/0000\d\d$/ }).first().innerText(); await c.page.getByRole("link", { name: certificateNo }).click(); await expect(c.page.getByRole("heading", { level: 1 })).toHaveText(certificateNo);
  verifyPath = (await c.page.getByRole("link", { name: "Halaman verifikasi" }).getAttribute("href"))!;
  const [file] = await Promise.all([c.page.waitForEvent("download"), c.page.getByRole("link", { name: "Unduh PDF" }).click()]); await file.saveAs("test-results/sertifikat.pdf");
  await expect(c.page.getByText(createHash("sha256").update(readFileSync("test-results/sertifikat.pdf")).digest("hex"))).toBeVisible();
  expect([...a.problems, ...c.problems]).toEqual([]);
});
test("verifikasi publik lewat QR, nomor dan nama, serta berkas PDF", async ({ page }) => {
  await page.goto(verifyPath); await expect(page.getByRole("heading", { name: "Sertifikat asli dan berlaku" })).toBeVisible(); await expect(page.getByText(certificateNo)).toBeVisible();
  const text = await page.locator("main").innerText(); expect(text).not.toMatch(/@|0800/); holder = await page.locator("dt", { hasText: /^Nama$/ }).locator("+ dd").innerText();
  await page.locator("#pdf").setInputFiles("test-results/sertifikat.pdf"); await expect(page.getByText("sama persis")).toBeVisible(); await page.locator("#pdf").setInputFiles({ name: "x.pdf", mimeType: "application/pdf", buffer: Buffer.concat([readFileSync("test-results/sertifikat.pdf"), Buffer.from(" ")]) }); await expect(page.getByText("berbeda dari dokumen")).toBeVisible();
  await page.getByRole("link", { name: "English" }).click(); await expect(page.getByRole("heading", { name: "Certificate is genuine and valid" })).toBeVisible();
  await page.goto("/verify"); await page.getByLabel("Nomor sertifikat").fill(certificateNo); await page.getByLabel("Nama pada sertifikat").fill("Orang Lain"); await page.getByRole("button", { name: "Periksa sertifikat" }).click(); await expect(page.getByText("Tidak ada sertifikat dengan kombinasi")).toBeVisible();
  await page.getByLabel("Nama pada sertifikat").fill(holder); await page.getByRole("button", { name: "Periksa sertifikat" }).click(); await expect(page).toHaveURL(new RegExp(`${verifyPath}$`));
  await page.goto(`/verify/${"A".repeat(43)}`); await expect(page.getByRole("heading", { name: "Sertifikat tidak ditemukan" })).toBeVisible();
});
test("peserta: portal, evaluasi, pendaftaran, dan koreksi", async ({ browser }) => {
  const { page, problems } = await as(browser, "peserta1"); await page.getByRole("link", { name: /Isi evaluasi/ }).click();
  for (const l of ["Isi program", "Instruktur", "Materi", "Fasilitas atau platform", "Kepuasan keseluruhan"]) await page.getByLabel(`${l}: 5 dari 5`).check({ force: true }); await page.getByLabel("9 dari 10").check({ force: true }); await page.getByRole("button", { name: "Kirim evaluasi" }).click(); await expect(page.getByText("evaluasi Anda sudah kami terima")).toBeVisible();
  await page.getByRole("link", { name: "Pelatihan", exact: true }).first().click(); await page.getByRole("button", { name: "Daftar" }).click(); await confirm(page, "Daftar"); await expect(page.getByText("Menunggu keputusan")).toBeVisible();
  await page.getByRole("link", { name: "Sertifikat saya" }).click(); await page.getByRole("link", { name: "Ajukan koreksi" }).click(); await page.getByLabel("Judul").fill("Koreksi gelar"); await page.getByLabel("Uraian").fill("Mohon tambahkan gelar S.Kom. sesuai ijazah terlampir."); await page.getByRole("button", { name: "Kirim permintaan", exact: true }).click(); await expect(page.getByText(/Permintaan terkirim dengan nomor TKT-/)).toBeVisible();
  await page.goto("/app"); await expect(page).toHaveURL(/\/portal$/); await page.goto("/portal/paspor"); await expect(page.getByText("Analisis risiko siber")).toBeVisible(); expect(problems).toEqual([]);
});
test("perusahaan hanya melihat pegawainya", async ({ browser }) => {
  const { page, problems } = await as(browser, "korporat-a"); await page.goto("/korporat/pegawai"); await expect(page.getByText("Adinda Larasati Uji")).toBeVisible(); await expect(page.getByText("Eka Puspita Uji")).toHaveCount(0);
  await page.goto("/korporat/sertifikat"); await expect(page.getByRole("link", { name: "PDF" })).toHaveCount(3); const other = await (await as(browser, "checker")).context.request.get("/api/export/laporan/sertifikat"); expect(other.status()).toBe(200);
  await page.goto("/app/pengguna"); await expect(page).toHaveURL(/\/korporat$/); expect(problems).toEqual([]);
});
test("pejabat mencabut sertifikat dan halaman publik langsung berubah", async ({ browser }) => {
  const { page } = await as(browser, "approver"); await page.goto("/app/sertifikat"); await page.getByRole("link", { name: certificateNo }).click(); await page.getByRole("button", { name: "Cabut sertifikat" }).click(); await confirm(page, "Cabut permanen", "Ditemukan pelanggaran ketentuan ujian."); await expect(page.getByText("Dicabut").first()).toBeVisible();
  await page.goto(verifyPath); await expect(page.getByRole("heading", { name: "Sertifikat sudah dicabut" })).toBeVisible();
});
