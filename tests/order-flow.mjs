// Uji pesanan dari meja end-to-end: pelanggan di HP, staf di layar kasir.
//
// Prasyarat: PostgreSQL, API mode PAYMENT_MODE=mock (DOKU Checkout QRIS; mode
// mock sengaja tidak mengembalikan checkoutUrl), worker, Next dengan
// BACKEND_URL, ALLOWED_ORIGINS memuat BASE_URL, akun staf, dan jam buka.
//   ADMIN_EMAIL=staf@toko.id ADMIN_PASSWORD=rahasia-staf-123 \
//     BASE_URL=http://127.0.0.1:3000 node tests/order-flow.mjs
//
// Mode mock mengonfirmasi pembayaran setelah ±3 detik saat worker
// merekonsiliasi; tombol "Periksa status pembayaran" mengantrekan rekonsiliasi
// lebih cepat. Pesanan QRIS DOKU yang belum dibayar hanya tampil di jalur Cek
// QRIS staf, dan "Uang masuk" tetap menjadi fallback manual.
//
// SHOTS=folder menyimpan tangkapan layar tiap langkah.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { chromium } from "playwright";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const EMAIL = process.env.ADMIN_EMAIL ?? "staf@toko.id";
const PASSWORD = process.env.ADMIN_PASSWORD ?? "rahasia-staf-123";
const SHOTS = process.env.SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

// Nomor acak supaya uji bisa diulang pada database yang sama.
const tableNo = 200 + Math.floor(Math.random() * 700);
const label = `Meja ${tableNo}`;

const browser = await chromium.launch();
const problems = [];
let step = "mulai";

function watch(page, name) {
  page.setDefaultTimeout(30000);
  page.on("pageerror", (error) => problems.push(`${name}: ${error.message}`));
  page.on("console", (message) => {
    // Respons 4xx yang memang diuji juga tercatat browser sebagai error.
    if (
      message.type() === "error" &&
      !/Failed to load resource/.test(message.text())
    )
      problems.push(`${name}: ${message.text()}`);
  });
}

async function shot(page, name) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

async function accessible(page, name) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  assert.deepEqual(
    violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`),
    [],
    `axe ${name}`,
  );
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  assert.ok(overflow <= 0, `${name} melebar ${overflow}px`);
}

const staffContext = await browser.newContext({
  viewport: { width: 1440, height: 900 },
});
const staff = await staffContext.newPage();
watch(staff, "staf");
const guestContext = await browser.newContext({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
  acceptDownloads: true,
});
const guest = await guestContext.newPage();
watch(guest, "tamu");

const button = (page, name) => page.getByRole("button", { name });
// exact: kartu Cek QRIS berlabel "Cek QRIS pesanan …" dan bukan tiket barista.
const ticket = (no) =>
  staff.getByRole("article", { name: `Pesanan ${no}, ${label}`, exact: true });
const check = (no) =>
  staff.getByRole("article", { name: `Cek QRIS pesanan ${no}, ${label}` });
const orderNo = async () => {
  await guest.getByText("Nomor pesanan").waitFor();
  return guest.locator('[class*="statusNumber"]').innerText();
};
const addFirst = async (query, name) => {
  await guest.getByLabel("Cari menu").fill(query);
  await button(guest, new RegExp(`^Tambah ${name}`))
    .first()
    .click();
};
const payKicker = guest.getByText(/^Pesanan \d{3} · Meja/);
const payOrderNo = async () => {
  await payKicker.waitFor();
  return (await payKicker.innerText()).match(/\d{3}/)[0];
};

try {
  step = "staf membuat meja";
  await staff.goto(BASE + "/admin/login", { waitUntil: "networkidle" });
  await staff.getByLabel("Email").fill(EMAIL);
  await staff.getByLabel("Kata sandi").fill(PASSWORD);
  await button(staff, "Masuk").click();
  await staff.getByRole("heading", { name: "Reservasi" }).waitFor();
  await staff.goto(BASE + "/admin/meja", { waitUntil: "networkidle" });
  await staff.getByLabel("Dari nomor").fill(String(tableNo));
  await staff.getByLabel("Sampai nomor").fill(String(tableNo));
  await staff.getByLabel("Area (opsional)").fill("Teras");
  await button(staff, "Tambah meja").click();
  await staff.getByText("1 meja ditambahkan.").waitFor();
  const row = staff.getByRole("row", { name: new RegExp(label) });
  const link = await row
    .getByRole("link", { name: "Buka" })
    .getAttribute("href");
  assert.match(link, /\/meja\/[A-Za-z0-9_-]{16,}$/);
  assert.ok(
    !link.includes(String(tableNo)),
    "nomor meja tidak boleh di tautan",
  );
  await staff
    .getByRole("img", { name: `QR untuk memesan dari ${label}` })
    .waitFor();
  await shot(staff, "01-staf-meja");

  step = "sambutan meja";
  await guest.goto(link, { waitUntil: "networkidle" });
  await guest.getByText(`Kamu duduk di ${label} · Teras`).waitFor();
  await guest.getByText(/Buka hari ini/).waitFor();
  assert.equal(await guest.locator(".site-header").isVisible(), false);
  await accessible(guest, "sambutan");
  await shot(guest, "02-sambutan");

  step = "menu dan pencarian";
  await button(guest, "Lihat menu").click();
  await guest.getByRole("heading", { name: "Menu", exact: true }).waitFor();
  assert.equal(await guest.locator("[data-section] li").count(), 64);
  await accessible(guest, "menu");
  await shot(guest, "03-menu");
  await guest.getByLabel("Cari menu").fill("tidak ada menu ini");
  await guest.getByText(/Tidak ada menu yang cocok/).waitFor();

  step = "lembar menu";
  await addFirst("cafe latte", "Cafe Latte");
  const sheet = guest.getByRole("dialog", { name: "Cafe Latte" });
  await sheet.waitFor();
  await sheet.getByText("Vanilla Ice Cream").waitFor();
  await sheet.getByRole("checkbox", { name: /Vanilla Ice Cream/ }).check();
  await sheet.getByRole("radio", { name: /Hangat/ }).check();
  // Es krim tidak ditawarkan untuk minuman hangat dan harganya ikut lepas.
  assert.equal(await sheet.getByText("Vanilla Ice Cream").count(), 0);
  await button(sheet, /Tambah · Rp\s19\.000/).waitFor();
  await sheet.getByRole("checkbox", { name: /Gula Aren/ }).check();
  await sheet.getByLabel(/Catatan untuk barista/).fill("kurang manis");
  await button(sheet, "Tambah Cafe Latte").click();
  await accessible(guest, "lembar menu");
  await shot(guest, "04-lembar");
  await button(sheet, /Tambah · Rp\s45\.000/).click();
  await sheet.waitFor({ state: "hidden" });
  await addFirst("nasi putih", "Nasi Putih");
  await button(guest, /2 item|3 item/)
    .first()
    .waitFor();
  await shot(guest, "05-keranjang-bar");

  step = "keranjang";
  await button(guest, /Lihat pesanan/).click();
  await guest.getByRole("heading", { name: "Pesanan kamu" }).waitFor();
  await guest.getByText("“kurang manis”").waitFor();
  await guest.getByText(/Total/).last().waitFor();
  await button(guest, /Bayar Rp\s51\.000/).click();
  await guest.getByText(/Isi nama dulu/).waitFor();
  await accessible(guest, "keranjang");
  await guest.getByLabel("Nama pemesan").fill("Rina");
  await guest.getByRole("radio", { name: /Bayar di kasir/ }).check();
  await shot(guest, "06-keranjang");
  // Keranjang bertahan saat halaman dimuat ulang.
  await guest.reload({ waitUntil: "networkidle" });
  assert.equal(await guest.getByLabel("Nama pemesan").inputValue(), "Rina");
  await button(guest, /Kirim pesanan · Rp\s51\.000/).click();

  step = "pesanan kasir";
  const first = await orderNo();
  await guest.getByText(`Tunjukkan nomor ${first} ke kasir`).first().waitFor();
  await accessible(guest, "status belum bayar");
  await shot(guest, "07-status-kasir");
  await staff.goto(BASE + "/admin/pesanan", { waitUntil: "networkidle" });
  await ticket(first).getByText("Belum bayar").waitFor();
  await ticket(first).getByText("“kurang manis”").waitFor();
  // Cafe Latte dingin dan hangat bernama sama: barista harus melihat sajiannya.
  await ticket(first).getByText("Hangat", { exact: true }).waitFor();
  await accessible(staff, "layar kasir");
  await shot(staff, "08-layar-kasir");

  step = "alur barista";
  await button(ticket(first), "Terima pembayaran").click();
  await ticket(first).getByText("Lunas · Kasir").waitFor();
  await guest.getByText("Pesananmu sudah masuk.").waitFor();
  await button(ticket(first), "Mulai buat").click();
  await guest.getByText("Pesananmu sedang dibuat.").waitFor();
  await button(ticket(first), "Kembalikan ke Masuk").click();
  await button(ticket(first), "Mulai buat").click();
  await button(ticket(first), "Siap, antar ke meja").click();
  await guest.getByText("Pesananmu sedang diantar ke mejamu.").waitFor();
  await shot(guest, "09-status-diantar");
  await button(ticket(first), "Sudah di meja").click();
  await ticket(first).waitFor({ state: "detached" });
  await guest.getByText("Selamat menikmati.").first().waitFor();
  await accessible(guest, "status selesai");

  step = "pesanan QRIS DOKU";
  await button(guest, "Pesan lagi").click();
  await addFirst("palm sugar", "Palm Sugar Coffee Latte");
  await button(guest, /Tambah · Rp\s21\.500/).click();
  await button(guest, /Lihat pesanan/).click();
  await guest.getByText(/QRIS DOKU Checkout/).waitFor();
  await guest.getByRole("radio", { name: /^QRIS dari HP/ }).check();
  await button(guest, /Bayar Rp\s21\.500/).click();
  await guest.getByRole("heading", { name: "Bayar dengan QRIS" }).waitFor();
  await guest.getByText("Menyiapkan halaman pembayaran QRIS...").waitFor();
  await guest.getByText(/Bayar dalam \d+:\d{2}/).waitFor();
  await button(guest, "Periksa status pembayaran").waitFor();
  // Mode mock tidak memberi checkoutUrl, jadi CTA halaman DOKU belum tampil dan
  // tidak ada instruksi QRIS statis apa pun.
  assert.equal(
    await guest
      .getByRole("link", { name: "Buka halaman pembayaran QRIS" })
      .count(),
    0,
    "checkoutUrl kosong di mode mock",
  );
  for (const forbidden of [
    "Ketik nominal ini, persis",
    "Salin angka",
    "Simpan gambar QRIS",
    "Saya sudah bayar",
  ])
    assert.equal(await guest.getByText(forbidden).count(), 0, forbidden);
  assert.equal(await guest.getByRole("img", { name: /^QRIS / }).count(), 0);
  await accessible(guest, "bayar DOKU");
  await shot(guest, "10-bayar-doku");
  const payOrder = await payKicker.innerText();
  assert.match(payOrder, /^Pesanan \d{3} · /);
  const qrisNo = payOrder.match(/\d{3}/)[0];

  step = "QRIS DOKU belum dibayar hanya di jalur Cek QRIS";
  await staff.reload({ waitUntil: "networkidle" });
  await check(qrisNo)
    .getByText(/Menunggu pembayaran QRIS DOKU/)
    .waitFor();
  assert.equal(await ticket(qrisNo).count(), 0, "belum masuk lajur barista");
  await accessible(staff, "cek QRIS DOKU");
  await shot(staff, "11-cek-qris-doku");

  step = "halaman status saat QRIS DOKU menunggu";
  await guest.goto(link + "?v=status", { waitUntil: "networkidle" });
  await guest.getByText("Selesaikan pembayaran QRIS dulu, ya.").waitFor();
  await guest.getByText("Menyiapkan halaman pembayaran QRIS...").waitFor();
  await guest.getByText("Belum bayar · QRIS").waitFor();
  await button(guest, "Lanjutkan pembayaran").click();
  await guest.getByText("Menyiapkan halaman pembayaran QRIS...").waitFor();
  await accessible(guest, "status DOKU menunggu");

  step = "kembali dari QRIS tidak membatalkan";
  await button(guest, "Kembali ke pesanan").click();
  await guest.getByText(/belum\s+selesai dibayar/).waitFor();
  await button(guest, /^Bayar Rp\s21\.500/).click();
  await guest.getByText("Menyiapkan halaman pembayaran QRIS...").waitFor();
  assert.equal(await payKicker.innerText(), payOrder, "pesanan yang sama");
  assert.equal(await payOrderNo(), qrisNo);

  step = "mengubah pesanan tidak membatalkan QRIS DOKU diam-diam";
  await button(guest, "Kembali ke pesanan").click();
  await button(guest, "Tambah Palm Sugar Coffee Latte").click();
  await button(guest, /^Bayar Rp\s43\.000/).click();
  await guest.getByText(/Bayar atau batalkan dulu/).waitFor();
  await button(guest, "Kurangi Palm Sugar Coffee Latte").click();
  await button(guest, /^Bayar Rp\s21\.500/).click();
  await guest.getByText("Menyiapkan halaman pembayaran QRIS...").waitFor();
  assert.equal(
    await payKicker.innerText(),
    payOrder,
    "pesanan lama dilanjutkan",
  );

  step = "QRIS DOKU dikonfirmasi lewat Periksa status";
  // Mode mock baru melaporkan sukses ±3 detik setelah halaman Checkout dibuat.
  await guest.waitForTimeout(3500);
  await button(guest, "Periksa status pembayaran").click();
  await guest.getByText("Pesananmu sudah masuk.").waitFor({ timeout: 30000 });
  await guest.getByText("Lunas · QRIS").waitFor();
  await accessible(guest, "status QRIS DOKU lunas");
  await shot(guest, "12-status-doku-lunas");
  await staff.reload({ waitUntil: "networkidle" });
  await ticket(qrisNo).getByText("Lunas · QRIS").waitFor();
  assert.equal(await check(qrisNo).count(), 0, "keluar dari jalur Cek QRIS");
  await shot(staff, "13-layar-kasir-doku-lunas");

  step = "isi keranjang keluar setelah QRIS DOKU lunas";
  await button(guest, "Pesan lagi").click();
  await guest.getByRole("heading", { name: "Menu", exact: true }).waitFor();
  assert.equal(
    await button(guest, /Lihat pesanan/).count(),
    0,
    "isi yang sudah dibayar keluar dari keranjang",
  );

  step = "ganti ke kasir lalu kembali ke QRIS";
  await addFirst("palm sugar", "Palm Sugar Coffee Latte");
  await button(guest, /Tambah · Rp\s21\.500/).click();
  await button(guest, /Lihat pesanan/).click();
  await guest.getByRole("radio", { name: /^QRIS dari HP/ }).check();
  await button(guest, /Bayar Rp\s21\.500/).click();
  await guest.getByText("Menyiapkan halaman pembayaran QRIS...").waitFor();
  await button(guest, "Ganti ke bayar di kasir").click();
  await guest.getByRole("heading", { name: "Pesanan kamu" }).waitFor();
  await button(guest, /Kirim pesanan · Rp\s21\.500/).waitFor();
  assert.equal(
    await guest.getByText(/belum\s+selesai dibayar/).count(),
    0,
    "pesanan DOKU dibatalkan saat ganti ke kasir",
  );
  await guest.getByRole("radio", { name: /^QRIS dari HP/ }).check();
  await button(guest, /Bayar Rp\s21\.500/).click();
  await guest.getByText("Menyiapkan halaman pembayaran QRIS...").waitFor();
  const fallbackOrder = await payOrderNo();
  const fallbackPayUrl = guest.url();

  step = "uang masuk saat tab tertutup (fallback manual DOKU)";
  // Browser HP sering membuang tab selama pelanggan membayar; kasir bisa
  // mencatat uang masuk manual bila webhook/rekonsiliasi belum mencatatnya.
  await guest.goto("about:blank");
  await staff.reload({ waitUntil: "networkidle" });
  await check(fallbackOrder)
    .getByText(/Menunggu pembayaran QRIS DOKU/)
    .waitFor();
  await button(check(fallbackOrder), "Uang masuk").click();
  await ticket(fallbackOrder).getByText("Lunas · QRIS").waitFor();
  assert.equal(await check(fallbackOrder).count(), 0);
  await guest.goto(fallbackPayUrl, { waitUntil: "networkidle" });
  assert.equal(
    await orderNo(),
    fallbackOrder,
    "langsung ke status, bukan bayar lagi",
  );
  await guest.getByText("Lunas · QRIS").waitFor();
  assert.equal(
    await button(guest, "Buka QRIS").count(),
    0,
    "tombol Buka QRIS tidak tampil untuk pesanan lunas",
  );
  assert.equal(
    await guest.getByRole("link", { name: "Buka pembayaran QRIS" }).count(),
    0,
  );
  await accessible(guest, "status fallback DOKU lunas");
  await shot(guest, "14-status-fallback-lunas");
  await button(guest, "Pesan lagi").click();
  await guest.getByRole("heading", { name: "Menu", exact: true }).waitFor();
  assert.equal(
    await button(guest, /Lihat pesanan/).count(),
    0,
    "isi yang sudah dibayar keluar dari keranjang",
  );

  step = "pelanggan membatalkan sendiri";
  await addFirst("iced tea", "Iced Tea");
  await button(guest, /Tambah · Rp\s8\.000/).click();
  await button(guest, /Lihat pesanan/).click();
  await guest.getByRole("radio", { name: /Bayar di kasir/ }).check();
  await button(guest, /Kirim pesanan/).click();
  await orderNo();
  await button(guest, "Batalkan pesanan").click();
  await button(guest, "Ya, batalkan").click();
  await guest.getByText("Pesanan ini dibatalkan.").waitFor();
  await guest.getByText("Kamu belum dikenai biaya apa pun.").waitFor();

  step = "HP lain tidak melihat pesanan ini";
  const other = await browser.newContext({
    viewport: { width: 360, height: 740 },
  });
  const stranger = await other.newPage();
  watch(stranger, "tamu lain");
  await stranger.goto(link + "?v=status", { waitUntil: "networkidle" });
  await stranger.getByText("Belum ada pesanan").waitFor();
  await accessible(stranger, "status kosong 360px");

  step = "ganti QR mematikan tautan lama";
  await staff.goto(BASE + "/admin/meja", { waitUntil: "networkidle" });
  await button(row, "Ganti QR").click();
  await button(row, "Ganti QR").click();
  await staff.getByText(`QR ${label} diganti`).waitFor();
  await stranger.goto(link, { waitUntil: "networkidle" });
  await stranger.getByText("QR meja ini tidak berlaku").waitFor();
  await accessible(stranger, "QR tidak berlaku");

  assert.deepEqual(problems, [], "error di console");
  console.log(`order flow OK (${label}, pesanan ${first}, ${qrisNo})`);
} catch (error) {
  console.error(`order flow FAILED pada "${step}":`, error.message);
  if (problems.length) console.error("console:", problems);
  await shot(guest, "gagal-tamu");
  await shot(staff, "gagal-staf");
  process.exitCode = 1;
} finally {
  await browser.close();
}
