// Uji dashboard staf end-to-end.
//
// Prasyarat: PostgreSQL, API (APP_ENV=development), Next start dengan
// BACKEND_URL, dan akun staf yang dibuat lewat cmd/admin create.
//   ADMIN_EMAIL=staf@toko.id ADMIN_PASSWORD=rahasia-staf-123 \
//     BASE_URL=http://localhost:3100 node tests/admin-flow.mjs
import { chromium } from "playwright";

const BASE = process.env.BASE_URL ?? "http://localhost:3100";
const EMAIL = process.env.ADMIN_EMAIL ?? "staf@toko.id";
const PASSWORD = process.env.ADMIN_PASSWORD ?? "rahasia-staf-123";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.setDefaultTimeout(45000);

const pad = (n) => String(n).padStart(2, "0");
const start = new Date(
  Date.now() + (500 + Math.floor(Math.random() * 900)) * 86400000,
);
start.setHours(9, 0, 0, 0);
const end = new Date(start.getTime() + 2 * 3600000);
const local = (d) =>
  d.getFullYear() +
  "-" +
  pad(d.getMonth() + 1) +
  "-" +
  pad(d.getDate()) +
  "T" +
  pad(d.getHours()) +
  ":" +
  pad(d.getMinutes());

try {
  await page.goto(BASE + "/admin", { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Perlu login" }).waitFor();

  await page.goto(BASE + "/admin/login", { waitUntil: "networkidle" });
  await page.getByLabel("Email").fill(EMAIL);
  await page.getByLabel("Kata sandi").fill(PASSWORD);
  await page.getByRole("button", { name: "Masuk" }).click();
  await page.getByRole("heading", { name: "Reservasi" }).waitFor();

  const row = page.locator("table tbody tr a").first();
  await row.waitFor();
  await row.click();
  await page.getByRole("heading", { name: "Detail reservasi" }).waitFor();
  await page.getByText("Bukti pembayaran").waitFor();

  await page.goto(BASE + "/admin/blocks", { waitUntil: "networkidle" });
  await page.getByLabel("Mulai").fill(local(start));
  await page.getByLabel("Selesai").fill(local(end));
  await page.getByLabel("Alasan").fill("Uji blokir dari browser");
  await page.getByRole("button", { name: "Buat blokir" }).click();
  await page.getByText("Blokir dibuat dan klaim slot aktif.").waitFor();

  await page.goto(BASE + "/admin/reviews", { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Telaah pembayaran" }).waitFor();
  await page.goto(BASE + "/admin/emails", { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Email gagal" }).waitFor();

  await page.getByRole("button", { name: "Keluar" }).click();
  await page.waitForURL("**/admin/login", { timeout: 20000 });
  console.log("admin flow OK");
} catch (error) {
  console.error("admin flow FAILED:", error.message);
  process.exitCode = 1;
} finally {
  await browser.close();
}
