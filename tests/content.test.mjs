import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseMenuResponse, parseSite } from "../src/content/api-parse.ts";
import { requestBackend } from "../src/content/request-core.ts";
import {
  BIG_CARDS,
  SERVING_PAIRS,
  buildMenuSections,
  displayName,
  featuredPhoto,
  sectionItems,
} from "../src/content/menu-layout.ts";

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

const featuredIds = [
  "kopi-dingin-palm-sugar-coffee-latte",
  "makanan-nasi-ayam-lombok-ijo",
  "non-kopi-ice-chocolate",
];

test("serving pairs join the same drink across iced and hot", () => {
  const byId = new Map(items.map((item) => [item.id, item]));
  const used = SERVING_PAIRS.flat();
  assert.equal(new Set(used).size, used.length);
  // "Ice Red Velvet Latte" dan "Hot Red Velvet" adalah minuman yang sama.
  const base = (name) => displayName(name).replace(/ Latte$/, "");
  for (const [icedId, hotId] of SERVING_PAIRS) {
    const iced = byId.get(icedId);
    const hot = byId.get(hotId);
    assert.ok(iced && hot, `${icedId} / ${hotId} ada di katalog`);
    assert.ok(["kopi-dingin", "non-kopi"].includes(iced.categoryId));
    assert.equal(hot.categoryId, "minuman-panas");
    assert.equal(base(iced.name), base(hot.name));
  }
});

test("menu layout shows every catalog item exactly once", () => {
  const sections = buildMenuSections(categories, featuredIds);
  assert.deepEqual(
    sections
      .flatMap(sectionItems)
      .map((item) => item.id)
      .sort(),
    items.map((item) => item.id).sort(),
  );
  assert.deepEqual(
    sections.map((section) => [section.id, section.count]),
    [
      ["kopi", 19],
      ["non-kopi", 10],
      ["makanan", 11],
      ["camilan", 8],
      ["tambahan", 16],
    ],
  );
  const drinks = sections
    .filter((section) => section.kind === "tiles")
    .flatMap((section) => section.cards);
  assert.equal(
    drinks.filter((card) => card.iced && card.hot).length,
    SERVING_PAIRS.length,
  );
});

test("menu layout places big cards, signature, and add-ons", () => {
  const [kopi, nonKopi] = buildMenuSections(categories, featuredIds);
  const big = [...kopi.cards, ...nonKopi.cards].filter((card) => card.big);
  assert.deepEqual(
    big.map((card) => card.key),
    BIG_CARDS.map((card) => card.id),
  );
  assert.deepEqual(
    big.map((card) => card.big.side),
    ["left", "right", "left", "left", "right"],
  );
  assert.ok(big.every((card) => card.big && !("cup" in card.big)));
  // Kartu besar pertama, lalu menu signature memimpin ubin kecil.
  assert.equal(kopi.cards[0].key, "kopi-dingin-americano");
  assert.equal(kopi.cards[1].key, featuredIds[0]);
  assert.equal(kopi.cards.filter((card) => card.signature).length, 1);
  assert.deepEqual(
    kopi.addOns.map((addOn) => addOn.price),
    [7000, 3500, 10000],
  );
});

test("featured photo keeps signature.webp for Palm Sugar", () => {
  const palm = items.find(
    (item) => item.id === "kopi-dingin-palm-sugar-coffee-latte",
  );
  const americano = items.find((item) => item.id === "kopi-dingin-americano");
  assert.equal(
    palm.photo.src,
    "/images/menu/palm-sugar-coffee-latte-dingin.webp",
  );
  assert.equal(featuredPhoto(palm).src, "/images/menu/signature.webp");
  assert.equal(
    featuredPhoto(americano).src,
    "/images/menu/americano-dingin.webp",
  );
});

test("menu layout keeps names readable and unknown categories visible", () => {
  assert.equal(displayName("Ice Chocolate"), "Chocolate");
  assert.equal(displayName("Hot Sweety Americano"), "Sweety Americano");
  assert.equal(displayName("Iced Tea"), "Iced Tea");
  const seasonal = {
    id: "musiman",
    label: "Musiman",
    description: "Menu musiman.",
    items: [
      {
        id: "musiman-es-cendol",
        name: "Es Cendol",
        price: 18000,
        tags: ["Iced"],
        categoryId: "musiman",
      },
    ],
  };
  const sections = buildMenuSections([...categories, seasonal]);
  assert.equal(sections.at(-1).id, "musiman");
  assert.equal(sections.at(-1).kind, "extras");
  // Tanpa menu unggulan tidak ada kartu bertanda Signature.
  assert.ok(
    sections
      .filter((section) => section.kind === "tiles")
      .flatMap((section) => section.cards)
      .every((card) => !card.signature),
  );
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
