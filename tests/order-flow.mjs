// Uji pesanan dari meja end-to-end: pelanggan di HP, staf di layar kasir.
//
// Prasyarat: PostgreSQL, API dengan ORDER_QRIS_PAYLOAD terisi (ALLOWED_ORIGINS
// memuat BASE_URL), worker, Next dengan BACKEND_URL, akun staf, dan jam buka.
//   ADMIN_EMAIL=staf@toko.id ADMIN_PASSWORD=rahasia-staf-123 \
//     BASE_URL=http://127.0.0.1:3000 node tests/order-flow.mjs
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

  step = "pesanan QRIS statis";
  await button(guest, "Pesan lagi").click();
  await addFirst("palm sugar", "Palm Sugar Coffee Latte");
  await button(guest, /Tambah · Rp\s21\.500/).click();
  await button(guest, /Lihat pesanan/).click();
  await guest.getByRole("radio", { name: /^QRIS dari HP/ }).check();
  await button(guest, /Bayar Rp\s21\.500/).click();
  await guest.getByRole("heading", { name: "Bayar dengan QRIS" }).waitFor();
  await guest.getByText("Ketik nominal ini, persis").waitFor();
  await guest.getByRole("img", { name: /^QRIS / }).waitFor();
  await guest.getByText(/Pastikan penerimanya/).waitFor();
  await accessible(guest, "bayar");
  await shot(guest, "10-bayar");
  const [download] = await Promise.all([
    guest.waitForEvent("download"),
    button(guest, "Simpan gambar QRIS").click(),
  ]);
  assert.match(download.suggestedFilename(), /^qris-pesanan-\d{3}\.png$/);

  step = "QRIS belum dibayar hanya di jalur Cek QRIS";
  const payKicker = guest.getByText(/^Pesanan \d{3} · Meja/);
  const payOrder = await payKicker.innerText();
  const check = (no) =>
    staff.getByRole("article", { name: `Cek QRIS pesanan ${no}, ${label}` });
  const qrisNo = payOrder.match(/\d{3}/)[0];
  await staff.reload({ waitUntil: "networkidle" });
  await check(qrisNo).getByText("Menunggu pelanggan bayar").waitFor();
  assert.equal(await ticket(qrisNo).count(), 0, "belum masuk lajur barista");

  step = "kembali dari QRIS tidak membatalkan";
  await button(guest, "Kembali ke pesanan").click();
  await guest.getByText(/belum\s+selesai dibayar/).waitFor();
  await button(guest, /^Bayar Rp\s21\.500/).click();
  await guest.getByText("Ketik nominal ini, persis").waitFor();
  assert.equal(await payKicker.innerText(), payOrder, "pesanan yang sama");

  step = "mengubah pesanan tidak membatalkan QRIS diam-diam";
  await button(guest, "Kembali ke pesanan").click();
  await button(guest, "Tambah Palm Sugar Coffee Latte").click();
  await button(guest, /^Bayar Rp\s43\.000/).click();
  await guest.getByText(/Bayar atau batalkan dulu/).waitFor();
  await button(guest, "Kurangi Palm Sugar Coffee Latte").click();
  await button(guest, /^Bayar Rp\s21\.500/).click();
  await guest.getByText("Ketik nominal ini, persis").waitFor();
  assert.equal(
    await payKicker.innerText(),
    payOrder,
    "pesanan lama dilanjutkan",
  );

  step = "ganti ke kasir lalu kembali ke QRIS";
  await button(guest, "Ganti ke bayar di kasir").click();
  await guest.getByRole("heading", { name: "Pesanan kamu" }).waitFor();
  await button(guest, /Kirim pesanan · Rp\s21\.500/).waitFor();
  await guest.getByRole("radio", { name: /^QRIS dari HP/ }).check();
  await button(guest, /Bayar Rp\s21\.500/).click();
  await guest.getByText("Ketik nominal ini, persis").waitFor();

  step = "QRIS diklaim lalu dicek kasir";
  // Tab bayar yang dibuka ulang memulihkan pesanan yang sama.
  await guest.reload({ waitUntil: "networkidle" });
  await guest.getByText("Ketik nominal ini, persis").waitFor();
  // Menu yang ditambahkan saat QRIS masih terbuka tidak ikut hilang.
  await button(guest, "Kembali ke pesanan").click();
  await button(guest, "Kembali ke menu").click();
  await addFirst("teh tawar", "Teh Tawar");
  await guest.goBack();
  await guest.getByRole("heading", { name: "Pesanan kamu" }).waitFor();
  await button(guest, "Lanjut bayar").click();
  const second = (await payKicker.innerText()).match(/\d{3}/)[0];
  await button(guest, "Saya sudah bayar").click();
  await guest.getByText("Kasir sedang mengecek pembayaranmu").waitFor();
  await guest.getByText("Dicek kasir · QRIS").waitFor();
  await accessible(guest, "status dicek kasir");
  await shot(guest, "11-status-dicek");
  await check(second)
    .getByText(/Minta dicek/)
    .waitFor();
  await staff.getByText(/Minta dicek QRIS:/).waitFor();
  await accessible(staff, "jalur cek QRIS");
  await shot(staff, "12-cek-qris");

  step = "kasir belum menemukan uangnya";
  await button(check(second), "Belum masuk").click();
  await check(second)
    .getByText(/Ditandai belum masuk/)
    .waitFor();
  await guest.getByText("Kasir belum menemukan pembayaranmu.").waitFor();
  await guest.getByText(/Kasir belum menemukan Rp/).waitFor();
  await accessible(guest, "status belum ditemukan");
  await shot(guest, "13-belum-ditemukan");
  assert.equal(
    await button(guest, "Batalkan pesanan").count(),
    0,
    "pesanan yang pernah diklaim hanya dibatalkan kasir",
  );
  await button(guest, "Sudah bayar, cek lagi").click();
  await check(second)
    .getByText(/Minta dicek/)
    .waitFor();
  await button(check(second), "Uang masuk").click();
  await ticket(second).getByText("Lunas · QRIS").waitFor();
  await guest.getByText("Pesananmu sudah masuk.").waitFor();
  await guest.getByText("Lunas · QRIS").waitFor();

  step = "tombol kembali HP";
  await button(guest, "Pesan lagi").click();
  await guest.getByRole("heading", { name: "Menu", exact: true }).waitFor();
  await guest.getByText(`Pesanan ${second}`).waitFor();
  await button(guest, /^1 .*Rp\s\d/).waitFor();
  await guest.goBack();
  await guest.getByText("Nomor pesanan").waitFor();

  step = "staf membatalkan pesanan lunas";
  await button(ticket(second), "Batalkan").click();
  await ticket(second).getByLabel("Alasan pembatalan").fill("bahan habis");
  await button(ticket(second), "Batalkan pesanan").click();
  await ticket(second)
    .getByText(/Kembalikan Rp/)
    .waitFor();
  await shot(staff, "14-pengembalian");
  await guest.getByText("Alasan: bahan habis").waitFor();
  await ticket(second)
    .getByLabel("Referensi pengembalian")
    .fill("tunai laci 1");
  await button(ticket(second), "Uang sudah dikembalikan").click();
  await ticket(second).waitFor({ state: "detached" });
  await button(staff, "Riwayat").click();
  await staff.getByText("Uang kembali: tunai laci 1").first().waitFor();

  step = "pelanggan membatalkan sendiri";
  await button(guest, "Pesan lagi").click();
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

  step = "uang masuk saat tab tertutup";
  // Browser HP sering membuang tab selama pelanggan membayar di e-wallet, dan
  // uangnya bisa masuk sebelum pelanggan menekan "Saya sudah bayar".
  await button(guest, "Pesan lagi").click();
  await addFirst("teh tawar", "Teh Tawar");
  await button(guest, /Lihat pesanan/).click();
  await guest.getByRole("radio", { name: /^QRIS dari HP/ }).check();
  await button(guest, /^Bayar Rp/).click();
  await guest.getByText("Ketik nominal ini, persis").waitFor();
  const third = (await payKicker.innerText()).match(/\d{3}/)[0];
  const payUrl = guest.url();
  await guest.goto("about:blank");
  await button(staff, "Berjalan").click();
  await button(check(third), "Uang sudah masuk").click();
  await ticket(third).getByText("Lunas · QRIS").waitFor();
  await guest.goto(payUrl, { waitUntil: "networkidle" });
  assert.equal(await orderNo(), third, "langsung ke status, bukan bayar lagi");
  await guest.getByText("Lunas · QRIS").waitFor();
  await button(guest, "Pesan lagi").click();
  await guest.getByRole("heading", { name: "Menu", exact: true }).waitFor();
  assert.equal(
    await button(guest, /Lihat pesanan/).count(),
    0,
    "isi yang sudah dibayar keluar dari keranjang",
  );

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
  console.log(`order flow OK (${label}, pesanan ${first} dan ${second})`);
} catch (error) {
  console.error(`order flow FAILED pada "${step}":`, error.message);
  if (problems.length) console.error("console:", problems);
  await shot(guest, "gagal-tamu");
  await shot(staff, "gagal-staf");
  process.exitCode = 1;
} finally {
  await browser.close();
}
