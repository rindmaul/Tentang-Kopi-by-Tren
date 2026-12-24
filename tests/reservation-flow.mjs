// Uji alur reservasi end-to-end di browser.
//
// Prasyarat: PostgreSQL (scripts/dev-db.sh), API mode mock, worker, dan
// Next.js dev/start dengan BACKEND_URL ke API. Contoh:
//   BACKEND_URL=http://127.0.0.1:8080 npx next dev -p 3100
//   BASE_URL=http://localhost:3100 node tests/reservation-flow.mjs
//
// Tes ini menuntut UI berbahasa Indonesia dan alur empat langkah. Mode mock
// tidak mengembalikan checkoutUrl, jadi panel pembayaran menampilkan status
// penyiapan dan tombol "Periksa status pembayaran".
import { chromium } from "playwright";

const BASE = process.env.BASE_URL ?? "http://localhost:3100";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.setDefaultTimeout(60000);

try {
  await page.goto(BASE + "/meeting-room/reservasi", {
    waitUntil: "networkidle",
  });
  await page.getByRole("heading", { name: "Pilih jadwal" }).waitFor();

  const days = page.locator('[class*="days"] button:not([disabled])');
  await days.first().waitFor();
  await days.nth(1).click();

  const slots = page.locator('[class*="slotGrid"] button:not([disabled])');
  await slots.first().waitFor();
  await slots.first().click();

  await page.getByRole("button", { name: /Lanjut ke data & menu/ }).click();
  await page.getByRole("heading", { name: "Data & menu" }).waitFor();

  await page.locator('input[autocomplete="name"]').fill("Rani Putri");
  await page.locator('input[autocomplete="tel"]').fill("0812-3456-7890");
  await page.locator('input[autocomplete="email"]').fill("rani@example.com");
  // StepDetails memakai LayoutPicker (radiogroup) dan satu select keperluan.
  await page.locator("select").first().selectOption({ index: 1 });
  await page
    .getByRole("radiogroup", { name: "Susunan meja" })
    .getByRole("radio")
    .first()
    .click();

  const plus = page.locator('ul[class*="picker"] button[aria-label^="Tambah"]');
  for (let i = 0; i < 5; i++) await plus.first().click();

  await page.getByRole("button", { name: /Lanjut ke konfirmasi/ }).click();
  await page.getByRole("heading", { name: "Tinjau reservasi" }).waitFor();
  await page.locator('input[type="checkbox"]').check();
  await page
    .getByRole("button", { name: /Konfirmasi & bayar via QRIS/ })
    .click();

  const checkStatus = page.getByRole("button", {
    name: /Periksa status pembayaran/,
  });
  await checkStatus.waitFor();
  await page
    .getByText(/Halaman pembayaran QRIS sedang disiapkan/)
    .first()
    .waitFor();

  // QR pembayaran tidak lagi dirender di dalam aplikasi.
  if ((await page.locator('img[alt="Kode QRIS pembayaran"]').count()) > 0) {
    throw new Error("QR pembayaran masih tampil di halaman reservasi");
  }
  if ((await page.getByRole("button", { name: /Unduh QR/ }).count()) > 0) {
    throw new Error("tombol unduh QR pembayaran masih tampil");
  }

  await page.waitForTimeout(4500);
  // Rekonsiliasi periodik bisa saja sudah mengonfirmasi lebih dulu.
  if (await checkStatus.isVisible()) await checkStatus.click();
  await page
    .getByRole("heading", { name: /Reservasi terkonfirmasi/ })
    .waitFor({ timeout: 60000 });

  // Tiket tetap membawa QR check-in.
  await page.locator('img[alt^="Kode check-in "]').waitFor();

  const code = await page
    .locator('[class*="ticket"] strong')
    .first()
    .innerText();
  if (!/^TK-\d{4}-[A-Z0-9]{3}$/.test(code.trim())) {
    throw new Error("kode reservasi tidak valid: " + code);
  }
  console.log("reservation flow OK:", code.trim());
} catch (error) {
  console.error("reservation flow FAILED:", error.message);
  process.exitCode = 1;
} finally {
  await browser.close();
}
