import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseMenuResponse, parseSite } from "../src/content/api-parse.ts";
import { requestBackend } from "../src/content/request-core.ts";

const categories = JSON.parse(
  readFileSync(
    new URL("../backend/internal/catalog/data/menu.json", import.meta.url),
    "utf8",
  ),
);
const fixture = JSON.parse(
  readFileSync(new URL("./fixtures/content-api.json", import.meta.url), "utf8"),
);
const items = categories.flatMap((category) => category.items);

test("backend seed covers all six menu groups", () => {
  assert.equal(categories.length, 6);
  assert.equal(items.length, 77);
  assert.deepEqual(
    categories.map((category) => category.items.length),
    [16, 16, 10, 11, 8, 16],
  );
  assert.equal(new Set(items.map((item) => item.id)).size, items.length);
  assert.ok(categories.every((category) => category.description.length > 0));
  assert.equal(
    items.find((item) => item.id === "camilan-fried-sausage")?.price,
    15000,
  );
  for (const item of items) {
    assert.ok(Number.isInteger(item.price) && item.price > 0);
    if (item.maxPrice) assert.ok(item.maxPrice >= item.price);
  }
});

test("mixed-format prices and featured items remain intact", () => {
  const byId = Object.fromEntries(items.map((item) => [item.id, item]));
  assert.equal(byId["makanan-doubel-indomie-varian-telur"].price, 20000);
  assert.equal(byId["camilan-paket-fried-sausage"].price, 18000);
  assert.equal(byId["tambahan-gula-cair"].price, 2500);
  assert.equal(byId["tambahan-extra-shoot-espresso"].price, 7000);
  assert.equal(byId["camilan-varian-pastry"].price, 15000);
});
test("featured prices are consistent with the first menu", () => {
  for (const [id, price] of [
    ["kopi-dingin-palm-sugar-coffee-latte", 21500],
    ["makanan-nasi-ayam-lombok-ijo", 35000],
    ["non-kopi-ice-chocolate", 16500],
  ]) {
    assert.equal(items.find((item) => item.id === id)?.price, price);
  }
});

test("API fixture is accepted by the runtime parsers", () => {
  assert.deepEqual(parseMenuResponse(fixture.menu), fixture.menu);
  assert.deepEqual(parseSite(fixture.site), fixture.site);
});

test("incomplete API payloads fail closed", () => {
  const missingTags = structuredClone(fixture.menu);
  delete missingTags.categories[0].items[0].tags;
  const missingAddress = structuredClone(fixture.site);
  delete missingAddress.address;
  assert.equal(parseMenuResponse(missingTags), null);
  assert.equal(parseSite(missingAddress), null);
});

test("backend request reports HTTP and network failures", async () => {
  const serverError = await requestBackend(
    "http://backend.test",
    "/v1/menu",
    async () => new Response("error", { status: 500 }),
  );
  const offline = await requestBackend(
    "http://backend.test",
    "/v1/menu",
    async () => {
      throw new TypeError("offline");
    },
  );
  assert.deepEqual(serverError, { ok: false, reason: "http" });
  assert.deepEqual(offline, { ok: false, reason: "network" });
});
