// Keranjang pesanan meja. Murni (hanya impor tipe) supaya bisa diuji di Node.
// Harga di sini hanya untuk ditampilkan; server menghitung ulang dan menolak
// bila total berbeda.
import type {
  CreateTableOrderRequest,
  TableOrder,
  TablePaymentMethod,
} from "./api-types";

export type CartLine = {
  /** Sidik jari isi baris: baris dengan isi sama digabung. */
  id: string;
  itemId: string;
  addOns: string[];
  note: string;
  quantity: number;
};

export type Cart = {
  lines: CartLine[];
  name: string;
  method: TablePaymentMethod;
  /** Pesanan QRIS dari keranjang ini yang masih ditunggu pembayarannya. */
  pendingOrderId: string | null;
};

export type CartLimits = {
  maxLines: number;
  maxQuantity: number;
  maxNoteLength: number;
  maxNameLength: number;
};

export type PricedItem = { id: string; name: string; price: number };

export const EMPTY_CART: Cart = {
  lines: [],
  name: "",
  method: "qris",
  pendingOrderId: null,
};

/** Keranjang lama tidak dipulihkan: meja dan harga bisa sudah berbeda. */
export const CART_TTL_MS = 12 * 60 * 60 * 1000;

const tidy = (value: string) => value.replace(/\s+/g, " ").trim();

export function lineId(itemId: string, addOns: string[], note: string): string {
  return JSON.stringify([
    itemId,
    [...addOns].sort(),
    tidy(note).toLocaleLowerCase("id"),
  ]);
}

export type AddResult = { cart: Cart; added: boolean };

/** Menambah baris; isi yang sama menambah jumlah baris lama. */
export function addLine(
  cart: Cart,
  input: { itemId: string; addOns: string[]; note: string; quantity: number },
  limits: CartLimits,
): AddResult {
  const note = tidy(input.note).slice(0, limits.maxNoteLength);
  const id = lineId(input.itemId, input.addOns, note);
  const existing = cart.lines.find((line) => line.id === id);
  if (existing) {
    const quantity = existing.quantity + input.quantity;
    if (quantity > limits.maxQuantity) return { cart, added: false };
    return {
      cart: {
        ...cart,
        lines: cart.lines.map((line) =>
          line.id === id ? { ...line, quantity } : line,
        ),
      },
      added: true,
    };
  }
  if (cart.lines.length >= limits.maxLines) return { cart, added: false };
  return {
    cart: {
      ...cart,
      lines: [
        ...cart.lines,
        {
          id,
          itemId: input.itemId,
          addOns: [...input.addOns].sort(),
          note,
          quantity: Math.min(Math.max(1, input.quantity), limits.maxQuantity),
        },
      ],
    },
    added: true,
  };
}

/** Jumlah nol menghapus baris. */
export function setQuantity(
  cart: Cart,
  id: string,
  quantity: number,
  limits: CartLimits,
): Cart {
  return {
    ...cart,
    lines: cart.lines.flatMap((line) => {
      if (line.id !== id) return [line];
      if (quantity <= 0) return [];
      return [{ ...line, quantity: Math.min(quantity, limits.maxQuantity) }];
    }),
  };
}

/** Harga satuan termasuk tambahan; null bila ada item yang tidak dikenal. */
export function unitPrice(
  line: Pick<CartLine, "itemId" | "addOns">,
  items: ReadonlyMap<string, PricedItem>,
): number | null {
  let total = 0;
  for (const id of [line.itemId, ...line.addOns]) {
    const item = items.get(id);
    if (!item) return null;
    total += item.price;
  }
  return total;
}

export function cartTotal(
  lines: CartLine[],
  items: ReadonlyMap<string, PricedItem>,
): number {
  return lines.reduce(
    (sum, line) => sum + (unitPrice(line, items) ?? 0) * line.quantity,
    0,
  );
}

export const cartCount = (lines: CartLine[]) =>
  lines.reduce((sum, line) => sum + line.quantity, 0);

/**
 * Membuang baris yang menunya sudah tidak dijual dan tambahan yang tidak lagi
 * ditawarkan, supaya keranjang lama tidak selalu ditolak server.
 */
export function pruneCart(
  cart: Cart,
  items: ReadonlyMap<string, PricedItem>,
  addOnRules: Record<string, string[]>,
): { cart: Cart; removed: number } {
  let removed = 0;
  let changed = false;
  const lines = cart.lines.flatMap((line) => {
    if (!items.has(line.itemId)) {
      removed += 1;
      changed = true;
      return [];
    }
    const allowed = new Set(addOnRules[line.itemId] ?? []);
    const addOns = line.addOns.filter((id) => allowed.has(id) && items.has(id));
    if (addOns.length === line.addOns.length) return [line];
    changed = true;
    return [{ ...line, addOns, id: lineId(line.itemId, addOns, line.note) }];
  });
  return { cart: changed ? { ...cart, lines } : cart, removed };
}

export function toOrderRequest(
  cart: Cart,
  tableToken: string,
  items: ReadonlyMap<string, PricedItem>,
): CreateTableOrderRequest {
  return {
    tableToken,
    customerName: tidy(cart.name),
    paymentMethod: cart.method,
    expectedTotal: cartTotal(cart.lines, items),
    lines: cart.lines.map((line) => ({
      itemId: line.itemId,
      quantity: line.quantity,
      addOns: line.addOns,
      ...(line.note ? { note: line.note } : {}),
    })),
  };
}

/**
 * Pesanan yang sudah dikirim berisi persis seperti permintaan ini. Dipakai
 * supaya menekan "Bayar" lagi melanjutkan pembayaran yang sama, bukan membuat
 * pesanan kedua.
 */
export function sameOrder(
  order: TableOrder,
  request: CreateTableOrderRequest,
): boolean {
  return (
    order.paymentMethod === request.paymentMethod &&
    order.customerName === request.customerName &&
    order.total === request.expectedTotal &&
    order.lines.length === request.lines.length &&
    order.lines.every((line, index) => {
      const wanted = request.lines[index];
      const addOns = line.addOns.map((addOn) => addOn.itemId);
      return (
        line.quantity === wanted.quantity &&
        lineId(line.itemId, addOns, line.note ?? "") ===
          lineId(wanted.itemId, wanted.addOns, wanted.note ?? "")
      );
    })
  );
}

/**
 * Mengeluarkan isi pesanan yang sudah lunas dari keranjang. Menu yang
 * ditambahkan setelah QR dibuat tidak ikut hilang.
 */
export function subtractOrder(
  cart: Cart,
  order: Pick<TableOrder, "lines">,
): Cart {
  const sent = new Map<string, number>();
  for (const line of order.lines) {
    const id = lineId(
      line.itemId,
      line.addOns.map((addOn) => addOn.itemId),
      line.note ?? "",
    );
    sent.set(id, (sent.get(id) ?? 0) + line.quantity);
  }
  const lines = cart.lines.flatMap((line) => {
    const taken = sent.get(line.id) ?? 0;
    if (taken === 0) return [line];
    const quantity = line.quantity - taken;
    return quantity > 0 ? [{ ...line, quantity }] : [];
  });
  return { ...cart, lines };
}

/**
 * Mengikuti pembayaran QRIS dari keranjang ini. Isinya baru dikeluarkan setelah
 * pelanggan menekan "Saya sudah bayar" atau kasir menerima uangnya, supaya bisa
 * dicoba lagi bila waktu bayarnya habis. Nomornya ikut tersimpan karena browser
 * HP sering memuat ulang tab saat pelanggan kembali dari e-wallet, jadi
 * perpindahan statusnya tidak selalu terlihat langsung.
 */
export function trackPayment(
  cart: Cart,
  orders: TableOrder[],
): { cart: Cart; settled?: TableOrder; paid: boolean } {
  // QRIS yang pernah diklaim sudah dikeluarkan dari keranjang. Bila kasir lalu
  // menandainya belum masuk, ia tidak boleh mengurangi keranjang untuk kedua
  // kalinya.
  const waiting = orders.find(
    (order) => order.status === "awaiting_payment" && !order.payment?.claimedAt,
  );
  const settled = orders.find(
    (order) => order.id === cart.pendingOrderId && order !== waiting,
  );
  // Uang yang sedang dicocokkan kasir juga sudah keluar dari pelanggan.
  const paid =
    settled !== undefined &&
    (Boolean(settled.timeline.paidAt) || Boolean(settled.payment?.claimedAt));
  let next = settled && paid ? subtractOrder(cart, settled) : cart;
  const pendingOrderId = waiting?.id ?? (settled ? null : cart.pendingOrderId);
  if (pendingOrderId !== next.pendingOrderId)
    next = { ...next, pendingOrderId };
  return { cart: next, settled, paid };
}

// --- penyimpanan ---

export function serializeCart(cart: Cart, now: number): string {
  return JSON.stringify({ v: 1, at: now, ...cart });
}

/** Membaca keranjang tersimpan; data rusak atau basi dianggap kosong. */
export function parseCart(raw: string | null, now: number): Cart {
  if (!raw) return EMPTY_CART;
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== "object" || data === null) return EMPTY_CART;
    const doc = data as Record<string, unknown>;
    if (
      doc.v !== 1 ||
      typeof doc.at !== "number" ||
      now - doc.at > CART_TTL_MS ||
      !Array.isArray(doc.lines)
    )
      return EMPTY_CART;
    const lines = doc.lines.flatMap((entry): CartLine[] => {
      if (typeof entry !== "object" || entry === null) return [];
      const line = entry as Record<string, unknown>;
      const { itemId, addOns, note, quantity } = line;
      if (
        typeof itemId !== "string" ||
        typeof note !== "string" ||
        typeof quantity !== "number" ||
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        !Array.isArray(addOns) ||
        !addOns.every((id): id is string => typeof id === "string")
      )
        return [];
      return [
        { id: lineId(itemId, addOns, note), itemId, addOns, note, quantity },
      ];
    });
    return {
      lines,
      name: typeof doc.name === "string" ? doc.name : "",
      method: doc.method === "cashier" ? "cashier" : "qris",
      pendingOrderId:
        typeof doc.pendingOrderId === "string" ? doc.pendingOrderId : null,
    };
  } catch {
    return EMPTY_CART;
  }
}
