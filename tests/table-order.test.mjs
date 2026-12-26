import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildMenuSections } from "../src/content/menu-layout.ts";
import {
  buildOrderMenu,
  notePlaceholder,
  orderItems,
  searchOrderMenu,
} from "../src/lib/order-menu.ts";
import {
  CART_TTL_MS,
  EMPTY_CART,
  addLine,
  cartCount,
  cartTotal,
  lineId,
  parseCart,
  pruneCart,
  sameOrder,
  serializeCart,
  setQuantity,
  subtractOrder,
  toOrderRequest,
  trackPayment,
  unitPrice,
} from "../src/lib/order-cart.ts";
import {
  canCancel,
  dokuPhase,
  isActive,
  isChecking,
  isDokuPayment,
  latestActive,
  lineName,
  needsPayment,
  orderLabel,
  paymentCheckoutUrl,
  paymentMissing,
  statusHeadline,
  statusLabel,
  timeline,
  wasClaimed,
} from "../src/lib/order-status.ts";

const categories = JSON.parse(
  readFileSync(
    new URL("../backend/internal/catalog/data/menu.json", import.meta.url),
    "utf8",
  ),
);
const site = JSON.parse(
  readFileSync(
    new URL("../backend/internal/catalog/data/site.json", import.meta.url),
    "utf8",
  ),
);
const sections = buildOrderMenu(
  buildMenuSections(categories, site.featuredIds),
  categories,
);
const items = orderItems(categories);
const limits = {
  maxLines: 30,
  maxQuantity: 20,
  maxNoteLength: 120,
  maxNameLength: 40,
};
const card = (key) =>
  sections.flatMap((s) => s.cards).find((c) => c.key === key);
const latte = {
  itemId: "kopi-dingin-cafe-latte",
  addOns: ["tambahan-extra-shoot-espresso"],
  note: "es sedikit",
  quantity: 2,
};

test("order menu shows all 77 items exactly once", () => {
  const ids = sections.flatMap((section) =>
    section.cards.flatMap((entry) => entry.options.map((o) => o.item.id)),
  );
  assert.equal(ids.length, 77);
  assert.equal(new Set(ids).size, 77);
  assert.deepEqual(
    sections.map((section) => section.id),
    ["kopi", "non-kopi", "makanan", "camilan", "tambahan"],
  );
});

test("iced and hot servings share one card", () => {
  const entry = card("kopi-dingin-cafe-latte");
  assert.deepEqual(
    entry.options.map((o) => [o.serving, o.item.price]),
    [
      ["dingin", 20500],
      ["hangat", 19000],
    ],
  );
  // Satu sajian tidak butuh label pilihan.
  assert.deepEqual(
    card("minuman-panas-espresso").options.map((o) => o.serving),
    [null],
  );
  assert.equal(card("non-kopi-ice-chocolate").name, "Chocolate");
});

test("signature comes first, the rest follow catalog order", () => {
  const kopi = sections[0].cards;
  assert.equal(kopi[0].key, "kopi-dingin-palm-sugar-coffee-latte");
  assert.equal(kopi[0].signature, true);
  assert.deepEqual(
    kopi.slice(1, 4).map((c) => c.key),
    [
      "kopi-dingin-americano",
      "kopi-dingin-cafe-latte",
      "kopi-dingin-cappuccino",
    ],
  );
});

test("items with a price range cannot be ordered from the table", () => {
  const ranged = structuredClone(categories);
  ranged[3].items[0].maxPrice = ranged[3].items[0].price + 5000;
  const id = ranged[3].items[0].id;
  const built = buildOrderMenu(buildMenuSections(ranged, []), ranged);
  assert.ok(
    built.every((s) =>
      s.cards.every((c) => c.options.every((o) => o.item.id !== id)),
    ),
  );
  assert.equal(orderItems(ranged).has(id), false);
});

test("search matches every word across names and servings", () => {
  const found = searchOrderMenu(sections, "  LATTE hot ");
  assert.ok(found.length > 0);
  assert.ok(
    found.every((s) =>
      s.cards.every((c) => c.options.some((o) => /latte/i.test(o.item.name))),
    ),
  );
  assert.equal(searchOrderMenu(sections, "zzz").length, 0);
  assert.equal(searchOrderMenu(sections, "   "), sections);
});

test("note hints fit the menu", () => {
  const hint = (key, index = 0) =>
    notePlaceholder(card(key), card(key).options[index]);
  assert.match(hint("makanan-indomie-varian"), /Indomie/);
  assert.match(hint("camilan-varian-pastry"), /pastry/i);
  assert.match(hint("kopi-dingin-cafe-latte", 0), /es sedikit/);
  assert.doesNotMatch(hint("kopi-dingin-cafe-latte", 1), /es sedikit/);
  assert.doesNotMatch(hint("minuman-panas-espresso"), /es sedikit/);
});

test("cart merges identical lines and prices add-ons", () => {
  let { cart } = addLine(EMPTY_CART, latte, limits);
  ({ cart } = addLine(
    cart,
    { ...latte, note: "  ES   sedikit ", quantity: 1 },
    limits,
  ));
  assert.equal(cart.lines.length, 1);
  assert.equal(cart.lines[0].quantity, 3);
  assert.equal(unitPrice(cart.lines[0], items), 27500);
  ({ cart } = addLine(cart, { ...latte, addOns: [], quantity: 1 }, limits));
  assert.equal(cart.lines.length, 2);
  assert.equal(cartCount(cart.lines), 4);
  assert.equal(cartTotal(cart.lines, items), 27500 * 3 + 20500);
  // Urutan tambahan tidak membuat baris baru.
  assert.equal(lineId("a", ["x", "y"], ""), lineId("a", ["y", "x"], " "));
});

test("cart respects quantity and line limits", () => {
  let { cart } = addLine(EMPTY_CART, { ...latte, quantity: 19 }, limits);
  let result = addLine(cart, { ...latte, quantity: 2 }, limits);
  assert.equal(result.added, false);
  assert.equal(result.cart.lines[0].quantity, 19);
  cart = setQuantity(cart, cart.lines[0].id, 99, limits);
  assert.equal(cart.lines[0].quantity, 20);
  cart = setQuantity(cart, cart.lines[0].id, 0, limits);
  assert.equal(cart.lines.length, 0);
  for (let i = 0; i < limits.maxLines; i += 1)
    ({ cart } = addLine(cart, { ...latte, note: `n${i}` }, limits));
  result = addLine(cart, { ...latte, note: "satu lagi" }, limits);
  assert.equal(result.added, false);
});

test("stale items and add-ons are removed from an old cart", () => {
  let { cart } = addLine(EMPTY_CART, latte, limits);
  ({ cart } = addLine(
    cart,
    { itemId: "menu-lama", addOns: [], note: "", quantity: 1 },
    limits,
  ));
  const pruned = pruneCart(cart, items, { [latte.itemId]: [] });
  assert.equal(pruned.removed, 1);
  assert.deepEqual(pruned.cart.lines[0].addOns, []);
  assert.equal(pruned.cart.lines[0].id, lineId(latte.itemId, [], "es sedikit"));
  const rules = { [latte.itemId]: latte.addOns };
  const clean = addLine(EMPTY_CART, latte, limits).cart;
  assert.equal(pruneCart(clean, items, rules).cart, clean);
});

test("order request carries only choices and the displayed total", () => {
  const { cart } = addLine(
    { ...EMPTY_CART, name: "  Rina   Putri " },
    latte,
    limits,
  );
  const request = toOrderRequest(cart, "token-meja", items);
  assert.deepEqual(request, {
    tableToken: "token-meja",
    customerName: "Rina Putri",
    paymentMethod: "qris",
    expectedTotal: 55000,
    lines: [
      {
        itemId: latte.itemId,
        quantity: 2,
        addOns: latte.addOns,
        note: "es sedikit",
      },
    ],
  });
});

test("stored cart survives a refresh but not corruption or age", () => {
  const now = Date.parse("2026-11-28T14:00:00+07:00");
  const { cart } = addLine(
    { ...EMPTY_CART, name: "Rina", method: "cashier" },
    latte,
    limits,
  );
  const raw = serializeCart(cart, now);
  assert.deepEqual(parseCart(raw, now + 1000), cart);
  assert.deepEqual(parseCart(raw, now + CART_TTL_MS + 1), EMPTY_CART);
  for (const bad of [null, "", "{", "[]", "null", '{"v":2,"at":1,"lines":[]}'])
    assert.deepEqual(parseCart(bad, now), EMPTY_CART);
  const broken = JSON.parse(raw);
  broken.lines.push({ itemId: 1 }, { ...cart.lines[0], quantity: -1 });
  broken.method = "transfer";
  const parsed = parseCart(JSON.stringify(broken), now);
  assert.equal(parsed.lines.length, 1);
  assert.equal(parsed.method, "qris");
});

const order = (status, patch = {}) => ({
  id: "1",
  orderNo: 21,
  displayNo: "021",
  businessDate: "2026-11-28",
  table: { number: 7, label: "Meja 07", area: "" },
  customerName: "Rina",
  paymentMethod: "qris",
  status,
  total: 55000,
  currency: "IDR",
  lines: [],
  payment: null,
  timeline: {},
  version: 1,
  createdAt: "2026-11-28T07:00:00Z",
  serverTime: "2026-11-28T07:00:00Z",
  ...patch,
});

test("timeline advances with the kitchen", () => {
  const states = (status, patch) =>
    timeline(order(status, patch)).map((step) => step.state);
  assert.deepEqual(states("awaiting_cashier"), ["now", "todo", "todo", "todo"]);
  assert.deepEqual(states("queued"), ["done", "now", "todo", "todo"]);
  assert.deepEqual(states("preparing"), ["done", "now", "todo", "todo"]);
  assert.deepEqual(states("delivering"), ["done", "done", "now", "todo"]);
  assert.deepEqual(states("completed"), ["done", "done", "done", "done"]);
  for (const ended of ["cancelled", "expired"])
    assert.deepEqual(states(ended), []);
  const [first] = timeline(
    order("awaiting_cashier", { paymentMethod: "cashier" }),
  );
  assert.equal(first.title, "Bayar di kasir");
  assert.match(first.detail, /021/);
});

const claimedAt = "2026-11-28T07:05:00Z";
const unpaid = () =>
  order("awaiting_payment", {
    payment: { state: "unpaid", qrContent: "000201" },
  });
const claimed = () =>
  order("payment_review", { payment: { state: "claimed", claimedAt } });
const missing = () =>
  order("awaiting_payment", {
    payment: {
      state: "missing",
      qrContent: "000201",
      claimedAt,
      missingAt: "2026-11-28T07:06:00Z",
    },
  });

test("static QRIS shows who has to act next", () => {
  const first = (o) => timeline(o)[0];
  assert.equal(first(unpaid()).title, "Bayar dengan QRIS");
  assert.match(first(unpaid()).detail, /55\.000/);
  assert.equal(first(claimed()).title, "Dicek kasir");
  assert.match(first(claimed()).detail, /55\.000/);
  assert.equal(first(missing()).title, "Pembayaran belum ditemukan");
  assert.equal(
    first(order("queued", { timeline: { paidAt: claimedAt } })).detail,
    "Lunas lewat QRIS, sudah dicek kasir.",
  );
  assert.equal(
    statusHeadline(missing()),
    "Kasir belum menemukan pembayaranmu.",
  );
  assert.equal(statusHeadline(claimed()), "Pembayaranmu sedang dicek kasir.");
  assert.equal(orderLabel(missing()), "Pembayaran belum ditemukan");
  assert.equal(orderLabel(claimed()), "Dicek kasir");
  assert.ok(needsPayment(missing()) && paymentMissing(missing()));
  assert.ok(!paymentMissing(unpaid()) && isChecking(claimed()));
  // Setelah "Saya sudah bayar", uangnya mungkin sudah masuk: hanya kasir yang
  // boleh membatalkan.
  assert.ok(canCancel(unpaid()));
  assert.ok(!canCancel(claimed()));
  assert.ok(!canCancel(missing()));
});

const dokuOrder = (status, payment = {}, extra = {}) =>
  order(status, {
    ...extra,
    payment: { provider: "doku", ...payment },
  });

test("legacy orders without provider stay on static QRIS", () => {
  const legacy = order("awaiting_payment", {
    payment: { state: "unpaid", qrContent: "000201" },
  });
  assert.equal(isDokuPayment(legacy), false);
  assert.equal(dokuPhase(legacy), null);
  assert.equal(paymentCheckoutUrl(legacy), undefined);
  assert.match(timeline(legacy)[0].detail, /Ketik .*55\.000/);
  assert.equal(
    orderLabel(order("awaiting_payment", { payment: { state: "missing" } })),
    "Pembayaran belum ditemukan",
  );
});

test("DOKU payment phases drive guest copy and actions", () => {
  const first = (o) => timeline(o)[0];

  const pending = dokuOrder("awaiting_payment", {
    state: "pending",
    checkoutUrl: "https://checkout.doku.com/pay/abc",
    expiresAt: "2026-11-28T07:30:00Z",
  });
  assert.equal(isDokuPayment(pending), true);
  assert.equal(dokuPhase(pending), "pending");
  assert.equal(
    paymentCheckoutUrl(pending),
    "https://checkout.doku.com/pay/abc",
  );
  assert.equal(first(pending).title, "Bayar dengan QRIS");
  assert.match(first(pending).detail, /QRIS DOKU/);
  assert.doesNotMatch(first(pending).detail, /Ketik/);
  assert.equal(statusHeadline(pending), "Selesaikan pembayaran QRIS dulu, ya.");
  assert.ok(needsPayment(pending));
  assert.ok(!isChecking(pending));
  assert.ok(!paymentMissing(pending));
  assert.ok(!wasClaimed(pending));
  assert.ok(canCancel(pending));

  const preparing = dokuOrder("awaiting_payment", { state: "preparing" });
  assert.equal(first(preparing).title, "Menyiapkan pembayaran QRIS");
  assert.equal(paymentCheckoutUrl(preparing), undefined);
  assert.ok(canCancel(preparing));

  const unknown = dokuOrder("awaiting_payment", { state: "unknown" });
  assert.equal(first(unknown).title, "Status pembayaran belum pasti");
  assert.equal(
    statusHeadline(unknown),
    "Status pembayaranmu sedang dipastikan.",
  );
  assert.equal(orderLabel(unknown), "Status pembayaran belum pasti");
  assert.ok(canCancel(unknown));

  const failed = dokuOrder("awaiting_payment", { state: "failed" });
  assert.equal(first(failed).title, "Pembayaran QRIS gagal");
  assert.equal(statusHeadline(failed), "Pembayaran QRIS belum berhasil.");
  assert.equal(orderLabel(failed), "Pembayaran QRIS gagal");
  assert.ok(canCancel(failed));

  const expired = dokuOrder("awaiting_payment", { state: "expired" });
  assert.equal(first(expired).title, "Waktu pembayaran habis");
  assert.equal(statusHeadline(expired), "Waktu pembayaran QRIS habis.");
  assert.equal(orderLabel(expired), "Waktu pembayaran habis");
  assert.ok(canCancel(expired));

  const closed = dokuOrder("awaiting_payment", { state: "closed" });
  assert.equal(first(closed).title, "Pembayaran ditutup");
  assert.equal(statusHeadline(closed), "Pembayaran QRIS ditutup.");
  assert.equal(orderLabel(closed), "Pembayaran ditutup");
  assert.ok(canCancel(closed));

  // Sudah tercatat lunas: tidak boleh dianggap perlu dibayar/dibatalkan.
  assert.ok(!canCancel(dokuOrder("awaiting_payment", { state: "paid" })));
  const queued = dokuOrder(
    "queued",
    { state: "paid", paidAt: claimedAt },
    { timeline: { paidAt: claimedAt } },
  );
  assert.equal(first(queued).title, "Pesanan diterima");
  assert.equal(first(queued).detail, "Lunas lewat QRIS DOKU.");
  assert.equal(statusHeadline(queued), "Pesananmu sudah masuk.");
  assert.ok(!needsPayment(queued));

  // Pembayaran DOKU yang masuk terlambat: backend mengisi paidAt, claimedAt,
  // dan state paid, tetapi pesanan tetap payment_review sampai kasir memutuskan.
  const review = dokuOrder(
    "payment_review",
    { state: "paid", claimedAt, paidAt: claimedAt },
    { timeline: { paidAt: claimedAt } },
  );
  assert.equal(statusHeadline(review), "Pembayaranmu sedang dicek kasir.");
  assert.equal(orderLabel(review), "Dicek kasir");
  assert.equal(first(review).title, "Dicek kasir");
  assert.match(first(review).detail, /55\.000/);
  assert.ok(isChecking(review));
  assert.ok(!needsPayment(review));
  assert.ok(!paymentMissing(review));
  assert.ok(!canCancel(review));
});

test("every status has a label and headline", () => {
  for (const status of [
    "awaiting_payment",
    "awaiting_cashier",
    "payment_review",
    "queued",
    "preparing",
    "delivering",
    "completed",
    "cancelled",
    "expired",
  ]) {
    assert.ok(statusLabel(status).length > 3, status);
    assert.ok(statusHeadline(order(status)).length > 3, status);
  }
  assert.ok(isActive(order("payment_review")));
  assert.ok(!isActive(order("completed")));
  assert.ok(canCancel(order("awaiting_cashier")));
  assert.ok(!canCancel(order("queued")));
});

test("latest active order wins", () => {
  const list = [
    order("preparing", { id: "a", createdAt: "2026-11-28T07:00:00Z" }),
    order("queued", { id: "b", createdAt: "2026-11-28T07:10:00Z" }),
    order("completed", { id: "c", createdAt: "2026-11-28T07:20:00Z" }),
  ];
  assert.equal(latestActive(list).id, "b");
  assert.equal(latestActive([order("expired")]), undefined);
});

test("hot and iced drinks with the same name stay apart", () => {
  assert.deepEqual(lineName({ name: "Cafe Latte", serving: "iced" }), {
    name: "Cafe Latte",
    serving: "Dingin",
  });
  assert.deepEqual(lineName({ name: "Hot Hazelnut Latte", serving: "hot" }), {
    name: "Hazelnut Latte",
    serving: "Hangat",
  });
  assert.deepEqual(lineName({ name: "Chicken Katsu" }), {
    name: "Chicken Katsu",
    serving: null,
  });
  // "Iced Tea" adalah nama minumannya, bukan awalan sajian.
  assert.equal(
    lineName({ name: "Iced Tea", serving: "iced" }).name,
    "Iced Tea",
  );
});

test("paying again resumes the same order only when nothing changed", () => {
  const { cart } = addLine({ ...EMPTY_CART, name: "Rina" }, latte, limits);
  const request = toOrderRequest(cart, "token", items);
  const sent = order("awaiting_payment", {
    lines: [
      {
        itemId: latte.itemId,
        name: "Cafe Latte",
        serving: "iced",
        quantity: 2,
        unitPrice: 27500,
        lineTotal: 55000,
        addOns: [
          { itemId: latte.addOns[0], name: "Extra Shot Espresso", price: 7000 },
        ],
        note: "es sedikit",
      },
    ],
  });
  assert.equal(sameOrder(sent, request), true);
  for (const change of [
    { paymentMethod: "cashier" },
    { customerName: "Sari" },
    { expectedTotal: 1 },
    { lines: [{ ...request.lines[0], quantity: 3 }] },
    { lines: [{ ...request.lines[0], note: "tanpa es" }] },
    { lines: [{ ...request.lines[0], addOns: [] }] },
    { lines: [...request.lines, ...request.lines] },
  ])
    assert.equal(sameOrder(sent, { ...request, ...change }), false);
});

const sentLatte = {
  itemId: latte.itemId,
  name: "Cafe Latte",
  serving: "iced",
  quantity: 2,
  unitPrice: 27500,
  lineTotal: 55000,
  addOns: [
    { itemId: latte.addOns[0], name: "Extra Shot Espresso", price: 7000 },
  ],
  note: "es sedikit",
};

test("a paid order leaves later additions in the cart", () => {
  let { cart } = addLine({ ...EMPTY_CART, name: "Rina" }, latte, limits);
  assert.deepEqual(subtractOrder(cart, { lines: [sentLatte] }).lines, []);
  // Setelah QR dibuat pelanggan menambah satu latte yang sama dan satu teh.
  ({ cart } = addLine(cart, { ...latte, quantity: 1 }, limits));
  ({ cart } = addLine(
    cart,
    { itemId: "non-kopi-iced-tea", addOns: [], note: "", quantity: 1 },
    limits,
  ));
  const rest = subtractOrder(cart, { lines: [sentLatte] });
  assert.deepEqual(
    rest.lines.map((line) => [line.itemId, line.quantity]),
    [
      [latte.itemId, 1],
      ["non-kopi-iced-tea", 1],
    ],
  );
  assert.equal(rest.name, "Rina");
});

test("QRIS payment settles even after the tab was reloaded", () => {
  const order = (status, extra = {}) => ({
    id: "a1",
    status,
    lines: [sentLatte],
    timeline: {},
    ...extra,
  });
  const { cart } = addLine(EMPTY_CART, latte, limits);
  const waiting = trackPayment(cart, [order("awaiting_payment")]);
  assert.equal(waiting.settled, undefined);
  assert.equal(waiting.cart.pendingOrderId, "a1");
  assert.equal(waiting.cart.lines.length, 1);
  // Tidak ada yang berubah selama masih menunggu.
  assert.equal(
    trackPayment(waiting.cart, [order("awaiting_payment")]).cart,
    waiting.cart,
  );

  // Dimuat ulang dari penyimpanan saat pesanan sudah lunas.
  const reloaded = parseCart(serializeCart(waiting.cart, 1), 2);
  assert.equal(reloaded.pendingOrderId, "a1");
  for (const status of ["queued", "preparing", "completed", "cancelled"]) {
    const paid = trackPayment(reloaded, [
      order(status, { timeline: { paidAt: "2026-12-01T03:00:00Z" } }),
    ]);
    assert.equal(paid.settled.status, status);
    assert.deepEqual(paid.cart.lines, []);
    assert.equal(paid.cart.pendingOrderId, null);
  }
  // "Saya sudah bayar": uangnya sudah keluar dari pelanggan.
  const review = trackPayment(reloaded, [
    order("payment_review", { payment: { state: "claimed", claimedAt: "x" } }),
  ]);
  assert.deepEqual(review.cart.lines, []);
  assert.equal(review.paid, true);

  // Batal atau kedaluwarsa sebelum dibayar: isinya bisa dicoba lagi.
  for (const status of ["expired", "cancelled"]) {
    const ended = trackPayment(reloaded, [order(status)]);
    assert.equal(ended.settled.status, status);
    assert.equal(ended.cart.lines.length, 1);
    assert.equal(ended.cart.pendingOrderId, null);
  }

  // Pesanan lama yang tidak berasal dari keranjang ini tidak menyentuh isinya.
  const other = trackPayment(cart, [order("queued")]);
  assert.equal(other.cart, cart);
  assert.equal(other.settled, undefined);
});

test("a QRIS order marked missing never takes from the cart twice", () => {
  const order = (status, payment, extra = {}) => ({
    id: "a1",
    status,
    lines: [sentLatte],
    timeline: {},
    payment,
    ...extra,
  });
  const claimedAt = "2026-12-02T07:00:00Z";
  let { cart } = addLine(EMPTY_CART, latte, limits);
  cart = trackPayment(cart, [
    order("awaiting_payment", { state: "unpaid" }),
  ]).cart;
  assert.equal(cart.pendingOrderId, "a1");

  // Diklaim: isi pesanan keluar dari keranjang.
  cart = trackPayment(cart, [
    order("payment_review", { state: "claimed", claimedAt }),
  ]).cart;
  assert.deepEqual(cart.lines, []);
  assert.equal(cart.pendingOrderId, null);

  // Pelanggan menambah latte yang sama, lalu kasir belum menemukan uangnya.
  ({ cart } = addLine(cart, latte, limits));
  const missingOrder = order("awaiting_payment", {
    state: "missing",
    claimedAt,
    missingAt: claimedAt,
  });
  const afterMissing = trackPayment(cart, [missingOrder]);
  assert.equal(afterMissing.cart.pendingOrderId, null);
  assert.equal(afterMissing.cart.lines.length, 1);

  // Akhirnya diterima kasir: latte baru tetap di keranjang.
  const settled = trackPayment(afterMissing.cart, [
    order(
      "queued",
      { state: "paid", claimedAt },
      { timeline: { paidAt: claimedAt } },
    ),
  ]);
  assert.equal(settled.cart.lines.length, 1);
  assert.equal(settled.cart.lines[0].quantity, latte.quantity);
});

test("DOKU payment settles the cart only when money is confirmed", () => {
  const withPayment = (status, payment, extra = {}) => ({
    id: "d1",
    status,
    lines: [sentLatte],
    timeline: {},
    payment: { provider: "doku", ...payment },
    ...extra,
  });
  const added = addLine(EMPTY_CART, latte, limits).cart;
  const cart = trackPayment(added, [
    withPayment("awaiting_payment", { state: "pending" }),
  ]).cart;
  assert.equal(cart.pendingOrderId, "d1");

  // Halaman pembayaran disiapkan/dibuka: isi keranjang ditahan.
  for (const state of ["preparing", "pending", "unknown", "failed"]) {
    const waiting = trackPayment(cart, [
      withPayment("awaiting_payment", { state }),
    ]);
    assert.equal(waiting.settled, undefined, state);
    assert.equal(waiting.cart.pendingOrderId, "d1", state);
    assert.equal(waiting.cart.lines.length, 1, state);
  }

  // state paid tetapi status belum berpindah: tetap ditahan.
  const race = trackPayment(cart, [
    withPayment("awaiting_payment", { state: "paid" }),
  ]);
  assert.equal(race.settled, undefined);
  assert.equal(race.cart.pendingOrderId, "d1");

  // Webhook sukses: pesanan queued + paid_at -> keranjang dikeluarkan.
  const queued = trackPayment(cart, [
    withPayment(
      "queued",
      { state: "paid", paidAt: claimedAt },
      { timeline: { paidAt: claimedAt } },
    ),
  ]);
  assert.equal(queued.settled.status, "queued");
  assert.equal(queued.paid, true);
  assert.deepEqual(queued.cart.lines, []);
  assert.equal(queued.cart.pendingOrderId, null);

  // Pembayaran terlambat/tidak cocok: payment_review dengan paidAt/claimedAt.
  const late = trackPayment(cart, [
    withPayment(
      "payment_review",
      { state: "paid", claimedAt, paidAt: claimedAt },
      { timeline: { paidAt: claimedAt } },
    ),
  ]);
  assert.equal(late.settled.status, "payment_review");
  assert.equal(late.paid, true);
  assert.deepEqual(late.cart.lines, []);
  assert.equal(late.cart.pendingOrderId, null);

  // Batal/kedaluwarsa sebelum dibayar: isi keranjang kembali bisa dipakai.
  for (const [status, state] of [
    ["cancelled", "closed"],
    ["expired", "expired"],
  ]) {
    const ended = trackPayment(cart, [withPayment(status, { state })]);
    assert.equal(ended.paid, false, status);
    assert.equal(ended.cart.lines.length, 1, status);
    assert.equal(ended.cart.pendingOrderId, null, status);
  }
});
