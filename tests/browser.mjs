import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";

const baseURL = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : {}),
});
await mkdir("test-results", { recursive: true });
const errors = [];
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  permissions: ["clipboard-read", "clipboard-write"],
});
const page = await context.newPage();
page.on("pageerror", (error) => errors.push(error.message));
await page.goto(baseURL, { waitUntil: "networkidle" });
await page.screenshot({
  path: "test-results/home-desktop.png",
  fullPage: true,
});
const nav = await page.locator(".desktop-nav").boundingBox();
const cta = await page.locator(".header-cta").boundingBox();
assert.ok(
  nav.x > 720 && nav.x + nav.width < cta.x,
  "Navbar must sit on the right, before the CTA",
);
const brand = await page.locator(".brand-lockup").boundingBox();
assert.ok(
  brand.x < 100 && brand.x + brand.width < nav.x,
  "Brand logos must be at the top left",
);
await page
  .getByRole("link", { name: /^Lihat Menu/ })
  .first()
  .click();
await page.waitForURL("**/menu");
assert.equal(await page.locator("[data-menu-item]").count(), 77);
await page
  .getByRole("navigation", { name: "Kategori menu" })
  .getByRole("link", { name: /^Makanan/ })
  .click();
await page.waitForFunction(() => location.hash === "#makanan");
await page.goto(`${baseURL}/kontak`);
await page.getByRole("button", { name: "Salin Alamat" }).click();
await page
  .getByRole("status")
  .filter({ hasText: "Alamat tersalin." })
  .waitFor();
assert.ok(
  (await page.evaluate(() => navigator.clipboard.readText())).includes(
    "Allerton Lane",
  ),
);
const accessibility = [];
for (const route of ["/", "/menu", "/tentang", "/kontak"]) {
  await page.goto(baseURL + route, { waitUntil: "networkidle" });
  // Periksa keadaan akhir, bukan di tengah animasi intro beranda.
  await page.waitForFunction(() =>
    [
      ...document.querySelectorAll(".brand-lockup, .nav-panel, [data-intro]"),
    ].every((el) => getComputedStyle(el).opacity === "1"),
  );
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  accessibility.push({ route, violations: results.violations });
}
const overflow = [];
for (const width of [320, 360, 390, 768, 1024, 1440]) {
  await page.setViewportSize({ width, height: 844 });
  for (const route of ["/", "/menu", "/tentang", "/kontak"]) {
    await page.goto(baseURL + route, { waitUntil: "networkidle" });
    const excess = await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    );
    if (excess > 1) overflow.push({ width, route, excess });
  }
}
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(baseURL, { waitUntil: "networkidle" });
await page.screenshot({ path: "test-results/home-mobile.png", fullPage: true });
await page.getByRole("button", { name: "Buka menu navigasi" }).click();
await page.screenshot({ path: "test-results/mobile-navigation.png" });
await page.keyboard.press("Escape");
assert.equal(
  await page
    .getByRole("button", { name: "Buka menu navigasi" })
    .getAttribute("aria-expanded"),
  "false",
);
await page.getByRole("button", { name: "Buka menu navigasi" }).click();
await page
  .locator("#mobile-navigation")
  .getByRole("link", { name: "Menu", exact: true })
  .click();
await page.waitForURL("**/menu");
// Drawer menutup dengan animasi geser, jadi tunggu sampai tersembunyi.
await page.locator("#mobile-navigation").waitFor({ state: "hidden" });
await page.emulateMedia({ reducedMotion: "reduce" });
await page.goto(baseURL);
assert.equal(
  await page
    .locator("#hero-title")
    .evaluate((el) => getComputedStyle(el).animationName),
  "none",
);
const nojs = await browser.newContext({
  javaScriptEnabled: false,
  viewport: { width: 390, height: 844 },
});
const staticPage = await nojs.newPage();
await staticPage.goto(baseURL);
assert.ok(await staticPage.getByRole("heading", { level: 1 }).isVisible());
assert.ok(await staticPage.locator(".noscript-nav").isVisible());
const summary = { errors, overflow, accessibility };
await writeFile(
  "test-results/browser-report.json",
  JSON.stringify(summary, null, 2),
);
await browser.close();
assert.deepEqual(errors, []);
assert.deepEqual(overflow, []);
assert.equal(
  accessibility.flatMap((result) => result.violations).length,
  0,
  "Accessibility violations; see report",
);
console.log(
  "PASS: routes, 77 menu items, clipboard, header layout, six viewport widths, mobile navigation, reduced motion, no-JS, and axe accessibility checks.",
);
