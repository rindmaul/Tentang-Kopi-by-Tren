import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";

const baseURL = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";
const source = JSON.parse(
  await readFile(
    new URL("../backend/internal/catalog/data/menu.json", import.meta.url),
    "utf8",
  ),
);
const items = source.flatMap((category) => category.items);
// 42 minuman menjadi 29 kartu (13 pasangan Iced/Hot), ditambah 11 makanan,
// 8 camilan, dan 16 tambahan.
const CARDS = 64;
const rupiah = (amount) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
const visibleCards = (page) => page.locator("[data-menu-card]:visible");
const statusIs = (page, text) =>
  page.waitForFunction(
    (expected) =>
      document.querySelector("main [role=status]")?.textContent === expected,
    text,
  );

const browser = await chromium.launch({ headless: true });
await mkdir("test-results", { recursive: true });
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${baseURL}/menu`, { waitUntil: "networkidle" });

  // Setiap item katalog punya tempat (dan jangkar) sendiri dengan harga yang benar.
  assert.equal(await page.locator("[data-menu-item]").count(), items.length);
  assert.equal(await page.locator("[data-menu-card]").count(), CARDS);
  const misses = await page.evaluate(
    (list) =>
      list.filter(({ id, name, price }) => {
        const card = document.getElementById(id)?.closest("[data-menu-card]");
        const text = card?.textContent.replace(/\s/g, "") ?? "";
        return !text.includes(name) || !text.includes(price);
      }),
    items.map((item) => ({
      id: item.id,
      name: item.name.replace(/^(Hot|Ice)\s+/, "").replace(/\s/g, ""),
      price: rupiah(item.price).replace(/\s/g, ""),
    })),
  );
  assert.deepEqual(misses, []);
  await page.screenshot({ path: "test-results/menu-desktop-top.png" });

  // Bar kategori berisi tautan ke tiap section dan mengikuti posisi scroll.
  const nav = page.getByRole("navigation", { name: "Kategori menu" });
  await nav.getByRole("link", { name: /^Makanan/ }).click();
  await page.waitForFunction(() => location.hash === "#makanan");
  await page.waitForFunction(() => {
    const { top } = document.getElementById("makanan").getBoundingClientRect();
    return top >= 0 && top < innerHeight / 2;
  });
  await page.waitForFunction(
    () =>
      document.querySelector('nav[aria-label="Kategori menu"] [aria-current]')
        ?.dataset.id === "makanan",
  );

  // Pencarian menyembunyikan kartu dan section yang tidak cocok.
  const search = page.getByRole("searchbox", { name: "Cari menu" });
  await search.fill("  MATCHA  ");
  await statusIs(page, "2 pilihan ditemukan");
  assert.deepEqual(
    await visibleCards(page).evaluateAll((cards) =>
      cards.map((card) => card.dataset.menuCard),
    ),
    ["kopi-dingin-ice-coffee-matcha-latte", "non-kopi-ice-green-matcha-latte"],
  );
  assert.equal(await nav.getByRole("link").count(), 2);
  await search.fill("menu-yang-tidak-ada");
  await page
    .getByRole("heading", { name: "Belum menemukan yang cocok." })
    .waitFor();
  assert.equal(await visibleCards(page).count(), 0);
  await page.getByRole("button", { name: "Tampilkan semua menu" }).click();
  await statusIs(
    page,
    `${CARDS} pilihan, dari kopi pertama hingga camilan terakhir`,
  );
  assert.equal(await visibleCards(page).count(), CARDS);
  assert.equal(await search.inputValue(), "");

  // Iced/Hot per kartu: deskripsi, harga, dan foto ikut berganti.
  const caramel = page.locator('[data-menu-card="kopi-dingin-caramel-latte"]');
  await caramel.scrollIntoViewIfNeeded();
  await caramel.getByRole("radio", { name: "Hot" }).check();
  await caramel.getByText("Latte hangat dengan sentuhan karamel.").waitFor();
  await caramel
    .getByText("Kopi susu dengan sentuhan manis karamel.")
    .waitFor({ state: "hidden" });
  await caramel
    .getByRole("img", { name: "Ilustrasi penyajian Caramel Latte" })
    .waitFor({ state: "hidden" });
  await caramel.getByRole("radio", { name: "Iced" }).check();
  await caramel.getByText("Kopi susu dengan sentuhan manis karamel.").waitFor();

  // Tombol Dingin/Hangat mengganti semua kartu di satu section.
  const nonCoffee = page.locator("#non-kopi");
  await nonCoffee.getByRole("button", { name: "Hangat" }).click();
  await page.waitForFunction(() =>
    [...document.querySelectorAll('#non-kopi input[value="hot"]')].every(
      (input) => input.checked,
    ),
  );
  assert.equal(
    await nonCoffee
      .getByRole("button", { name: "Hangat" })
      .getAttribute("aria-pressed"),
    "true",
  );
  await nonCoffee.getByRole("button", { name: "Dingin" }).click();
  await page.waitForFunction(() =>
    [...document.querySelectorAll('#non-kopi input[value="iced"]')].every(
      (input) => input.checked,
    ),
  );

  // Tautan ke item hangat membuka kartu gabungannya dalam sajian hangat.
  await page.goto(`${baseURL}/menu#minuman-panas-hot-chocolate`, {
    waitUntil: "networkidle",
  });
  await page.waitForFunction(
    () =>
      document.querySelector(
        '[data-menu-card="non-kopi-ice-chocolate"] input[value="hot"]',
      )?.checked,
  );

  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
      `Overflow at ${width}`,
    );
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.screenshot({ path: "test-results/menu-mobile-top.png" });
  await nav.getByRole("link", { name: /^Non Coffee/ }).click();
  await page.waitForFunction(() => location.hash === "#non-kopi");
  await page.waitForTimeout(900);
  await page.screenshot({ path: "test-results/menu-mobile-products.png" });
  // Navbar bisa tersembunyi setelah lompatan jauh; kembali ke atas dulu.
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.locator('.site-header[data-hidden="false"]').waitFor();
  await page.getByRole("button", { name: "Buka menu navigasi" }).click();
  assert.equal(await page.locator("#mobile-navigation").isVisible(), true);
  await page.keyboard.press("Escape");
  await page.locator("#mobile-navigation").waitFor({ state: "hidden" });

  // Reduced motion menghentikan gerak dan mengembalikan keadaan diam.
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "dark" });
  await page.waitForFunction(
    () =>
      getComputedStyle(document.querySelector("main")).backgroundColor ===
        "rgb(242, 236, 226)" &&
      !document.querySelector("main").style.getPropertyValue("--paper-rgb"),
  );
  const accessibility = await new AxeBuilder({ page })
    .include("main")
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  assert.deepEqual(
    accessibility.violations.map(({ id, nodes }) => ({
      id,
      targets: nodes.map((node) => node.target),
    })),
    [],
  );

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${baseURL}/menu#kopi-dingin-cafe-latte`, {
    waitUntil: "networkidle",
  });
  const bounds = await page.locator("#kopi-dingin-cafe-latte").boundingBox();
  assert.ok(
    bounds.y >= 84 && bounds.y < 1000,
    "Home page item anchors remain reachable below navigation",
  );
  // Gambar yang dirender (termasuk lapisan sajian yang sedang tersembunyi)
  // harus termuat. Thumbnail/pratinjau yang `display: none` di lebar ini
  // memang tidak dimuat.
  const rendered = (img) => img.getClientRects().length > 0;
  for (const photo of await page.locator("main img").all()) {
    if (!(await photo.evaluate(rendered))) continue;
    // Gulir bingkainya, bukan atlas yang lebih besar di dalamnya.
    await photo.evaluate((img) =>
      img.parentElement.scrollIntoView({ block: "center" }),
    );
    await page.waitForFunction(
      (img) => img.complete && img.naturalWidth > 0,
      await photo.elementHandle(),
    );
  }
  await page.waitForFunction(() =>
    [...document.querySelectorAll("main img")]
      .filter((img) => img.getClientRects().length > 0)
      .every((img) => img.complete && img.naturalWidth > 0),
  );
  assert.deepEqual(errors, []);

  // Tanpa JavaScript: semua kartu tampil dan Iced/Hot tetap bekerja (radio + :has).
  const noJS = await browser.newContext({ javaScriptEnabled: false });
  const staticPage = await noJS.newPage();
  await staticPage.goto(`${baseURL}/menu`);
  assert.equal(
    await staticPage.locator("[data-menu-item]").count(),
    items.length,
  );
  assert.equal(await visibleCards(staticPage).count(), CARDS);
  assert.equal(await staticPage.getByRole("search").isVisible(), false);
  const latte = staticPage.locator('[data-menu-card="kopi-dingin-cafe-latte"]');
  await latte.getByRole("radio", { name: "Hot" }).check();
  await latte.getByText("Kopi dan susu hangat yang lembut.").waitFor();
  console.log(
    "PASS: 77 source items in 64 cards with prices, category links + scroll spy, search, empty/reset, Iced/Hot per card and per section, hot deep link, 5 viewport widths, mobile navigation, reduced motion, axe, item anchors, images, no-JS.",
  );
} finally {
  await browser.close();
}
