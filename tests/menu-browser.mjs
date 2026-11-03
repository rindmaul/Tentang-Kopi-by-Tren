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
  assert.equal(await page.locator("[data-menu-item]").count(), 77);
  for (const category of source) {
    for (const item of category.items) {
      const card = page.locator(`[data-menu-item="${item.id}"]`);
      assert.equal(await card.locator("h3").textContent(), item.name);
      const formattedPrice = new Intl.NumberFormat("id-ID", {
        style: "currency",
        currency: "IDR",
        maximumFractionDigits: 0,
      }).format(item.price);
      assert.ok(
        (
          await card.locator("[aria-label]").last().getAttribute("aria-label")
        ).includes(formattedPrice),
      );
    }
  }
  await page.screenshot({ path: "test-results/menu-desktop-top.png" });
  await page.getByRole("button", { name: "Makanan", exact: true }).click();
  assert.equal(await page.locator("[data-menu-item]").count(), 11);
  await page.getByRole("button", { name: "Semua", exact: true }).click();
  await page.getByRole("searchbox", { name: "Cari menu" }).fill("  MATCHA  ");
  assert.equal(await page.locator("[data-menu-item]").count(), 3);
  assert.equal(await page.getByRole("status").textContent(), "3 pilihan");
  await page.getByRole("button", { name: "Hot Drinks", exact: true }).click();
  assert.equal(await page.locator("[data-menu-item]").count(), 1);
  await page.getByRole("searchbox").fill("menu-yang-tidak-ada");
  assert.equal(await page.locator("[data-menu-item]").count(), 0);
  await page.getByRole("button", { name: "Tampilkan semua menu" }).click();
  assert.equal(await page.locator("[data-menu-item]").count(), 77);
  await page.locator("summary").click();
  assert.equal(await page.locator("details[open] dt").count(), 77);
  assert.ok(
    (await page.locator("details[open]").textContent())
      .replace(/\s/g, "")
      .includes("Rp25.000"),
  );
  await page.locator("summary").click();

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
  await page.getByRole("button", { name: "Non Coffee", exact: true }).click();
  await page.locator("#non-kopi").scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/menu-mobile-products.png" });
  assert.equal(await page.locator("[data-menu-item]").count(), 10);
  await page.getByRole("button", { name: "Buka menu navigasi" }).click();
  assert.equal(await page.locator("#mobile-navigation").isVisible(), true);
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("#mobile-navigation").isVisible(), false);
  await page.getByRole("button", { name: "Semua", exact: true }).click();
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "dark" });
  assert.equal(
    await page
      .locator("main")
      .evaluate((node) => getComputedStyle(node).backgroundColor),
    "rgb(242, 236, 226)",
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
  // Visit every image so lazy loading is exercised, then verify successful decoding.
  for (const photo of await page.locator("main img").all()) {
    // Scroll the visible frame, not the larger image atlas clipped inside it.
    await photo.locator("..").scrollIntoViewIfNeeded();
    await page.waitForFunction(
      (img) => img.complete && img.naturalWidth > 0,
      await photo.elementHandle(),
    );
  }
  await page.waitForFunction(() =>
    [...document.querySelectorAll("main img")].every(
      (img) => img.complete && img.naturalWidth > 0,
    ),
  );
  assert.deepEqual(errors, []);
  const noJS = await browser.newContext({ javaScriptEnabled: false });
  const staticPage = await noJS.newPage();
  await staticPage.goto(`${baseURL}/menu`);
  assert.equal(await staticPage.locator("[data-menu-item]").count(), 77);
  await staticPage.locator("summary").click();
  assert.equal(await staticPage.locator("details[open] dt").count(), 77);
  console.log(
    "PASS: 77 source items and prices, search, categories, empty/reset, full menu, 5 viewport widths, mobile navigation, dark preference, reduced motion, axe, item anchors, images, no-JS.",
  );
} finally {
  await browser.close();
}
