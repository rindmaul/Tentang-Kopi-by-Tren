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
test("menu covers all six groups in the supplied Daftar Menu sheet", () => {
  assert.equal(categories.length, 6);
  assert.equal(items.length, 72);
  assert.deepEqual(
    categories.map((category) => category.items.length),
    [14, 16, 10, 9, 8, 15],
  );
  assert.equal(new Set(items.map((item) => item.id)).size, items.length);
  const sausage = items.filter((item) => item.id === "camilan-fried-sausage");
  assert.equal(sausage.length, 1);
  assert.equal(sausage[0].price, 15000);
  for (const item of items) {
    assert.ok(Number.isInteger(item.price) && item.price > 0);
    if (item.maxPrice) assert.ok(item.maxPrice >= item.price);
  }
});
test("additional rows and mixed-format source prices are preserved", () => {
  const byId = Object.fromEntries(items.map((item) => [item.id, item]));
  assert.equal(byId["makanan-doubel-indomie-varian-telur"].price, 20000);
  assert.equal(byId["camilan-paket-fried-sausage"].price, 18000);
  assert.equal(byId["tambahan-gula-cair"].price, 2500);
  assert.equal(byId["tambahan-extra-shoot-espresso"].price, 7000);
  assert.equal(byId["camilan-varian-pastry"].price, 10000);
  assert.equal(byId["camilan-varian-pastry"].maxPrice, 25000);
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
