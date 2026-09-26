import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const categories = JSON.parse(
  readFileSync(
    new URL("../src/content/menu.json", import.meta.url),
    "utf8",
  ).replace(/^\uFEFF/, ""),
);
const items = categories.flatMap((category) => category.items);
test("menu matches the approved source and sausage correction", () => {
  assert.equal(categories.length, 5);
  assert.equal(items.length, 58);
  assert.equal(new Set(items.map((item) => item.id)).size, items.length);
  const sausage = items.filter((item) => item.name === "Fried Sausage");
  assert.equal(sausage.length, 1);
  assert.equal(sausage[0].price, 15000);
  for (const item of items) {
    assert.ok(Number.isInteger(item.price) && item.price > 0);
    if (item.maxPrice) assert.ok(item.maxPrice >= item.price);
  }
});
test("featured prices are consistent with the first menu", () => {
  for (const [id, price] of [
    ["kopi-dingin-palm-sugar-coffee-latte", 20000],
    ["makanan-nasi-ayam-lombok-ijo", 30000],
    ["non-kopi-ice-chocolate", 15000],
  ]) {
    assert.equal(items.find((item) => item.id === id)?.price, price);
  }
});
