import { expect, test } from "@playwright/test";
import { Client } from "pg";

test.describe.configure({ mode: "serial" });
const email = "akun.baru@uji.example.invalid", first = "rangkaian-hujan-sore-41", second = "perahu-kayu-merah-58";
/** Tautan dibaca dari antrean email karena server uji tidak mengirim email keluar. */
async function link(template: string) {
  const db = new Client({ connectionString: `${process.env.TEST_PG_URL ?? "postgresql://postgres@127.0.0.1:5433"}/rticert` });
  await db.connect();
  const { rows } = await db.query("select body from notifications where recipient_email = $1 and template_code = $2 order by created_at desc limit 1", [email, template]);
  await db.end();
  return new URL(/https?:\/\/\S+/.exec(rows[0].body)![0]).pathname;
}
const login = async (page: import("@playwright/test").Page, password: string) => { await page.goto("/masuk"); await page.getByLabel("Email").fill(email); await page.getByLabel("Kata sandi", { exact: true }).fill(password); await page.getByRole("button", { name: "Masuk", exact: true }).click(); };

test("peserta membuat akun, memverifikasi email, lalu masuk", async ({ page }) => {
  await page.goto("/daftar"); await page.getByLabel(/Nama lengkap/).fill("Peserta Baru Uji"); await page.getByLabel("Email").fill(email); await page.getByLabel(/Nomor telepon/).fill("0800-000-0099"); await page.getByLabel("Kata sandi", { exact: true }).fill("pendek"); await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Buat akun" }).click(); await expect(page.getByText("minimal 12 karakter.").first()).toBeVisible(); await expect(page.getByLabel(/Nama lengkap/)).toHaveValue("Peserta Baru Uji");
  await page.getByLabel("Kata sandi", { exact: true }).fill(first); await page.getByRole("button", { name: "Buat akun" }).click(); await expect(page.getByText("Periksa kotak masuk")).toBeVisible();
  await login(page, first); await expect(page.getByText("tidak cocok")).toBeVisible();
  const url = await link("account.verify_email"); await page.goto(url); await page.getByRole("button", { name: "Aktifkan akun" }).click(); await expect(page.getByText("Email terverifikasi")).toBeVisible();
  await login(page, first); await expect(page).toHaveURL(/\/portal$/);
  await page.goto(url); await page.getByRole("button", { name: "Aktifkan akun" }).click(); await expect(page.getByText("tidak berlaku")).toBeVisible();
});
test("peserta mengatur ulang kata sandi", async ({ page }) => {
  await page.goto("/lupa-sandi"); await page.getByLabel("Email").fill(email); await page.getByRole("button", { name: "Kirim tautan" }).click(); await expect(page.getByText("Bila email itu terdaftar")).toBeVisible();
  const url = await link("account.reset_password"); await page.goto(url); await page.getByLabel("Kata sandi baru").fill(second); await page.getByLabel("Ulangi kata sandi").fill(second); await page.getByRole("button", { name: "Simpan kata sandi" }).click(); await expect(page.getByText("Kata sandi tersimpan")).toBeVisible();
  await login(page, first); await expect(page.getByText("tidak cocok")).toBeVisible(); await login(page, second); await expect(page).toHaveURL(/\/portal$/);
  await page.goto(url); await page.getByLabel("Kata sandi baru").fill(first); await page.getByLabel("Ulangi kata sandi").fill(first); await page.getByRole("button", { name: "Simpan kata sandi" }).click(); await expect(page.getByText("tidak berlaku atau sudah kedaluwarsa")).toBeVisible();
});
