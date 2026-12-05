// Tata letak halaman /menu: mengubah kategori dari API menjadi section tampilan.
// Murni (tanpa impor runtime) supaya bisa dipakai server, client, dan test Node.
import type { MenuCategory, MenuItem } from "./types";

export type Serving = "iced" | "hot";

export type CupImage = { src: string; width: number; height: number };

export type DrinkCard = {
  /** Kunci stabil untuk DOM dan React: id item pertama pada kartu. */
  key: string;
  /** Nama tampil; awalan sajian ("Ice"/"Hot") dibuang karena kartu punya penandanya. */
  name: string;
  iced?: MenuItem;
  hot?: MenuItem;
  signature: boolean;
  big?: { side: "left" | "right"; cup?: CupImage };
  search: string;
};

export type ListedItem = { item: MenuItem; search: string };
export type AddOn = { id: string; label: string; price: number };

type SectionBase = {
  id: string;
  label: string;
  description: string;
  count: number;
};
export type TileSection = SectionBase & {
  kind: "tiles";
  cards: DrinkCard[];
  /** Zona espresso: latar gelap bertepi ombak. */
  zone: boolean;
  /** Sisipan foto bar setelah section ini. */
  band: boolean;
  addOns: AddOn[];
};
export type ListSection = SectionBase & {
  kind: "list";
  items: ListedItem[];
  /** Foto pratinjau di kiri (bergantian antar-section). */
  flip: boolean;
  ring: boolean;
};
export type ExtrasSection = SectionBase & {
  kind: "extras";
  items: ListedItem[];
};
export type MenuSection = TileSection | ListSection | ExtrasSection;

/**
 * Sajian dingin dan hangat dari minuman yang sama: [id dingin, id hangat].
 * Ditulis eksplisit, bukan ditebak dari nama, supaya dua minuman berbeda tidak
 * pernah tergabung. Item hangat tanpa pasangan di sini tampil sebagai kartu
 * sendiri. `tests/content.test.mjs` memeriksa daftar ini terhadap data katalog.
 */
export const SERVING_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ["kopi-dingin-americano", "minuman-panas-americano"],
  ["kopi-dingin-cafe-latte", "minuman-panas-cafe-latte"],
  ["kopi-dingin-cappuccino", "minuman-panas-cappuccino"],
  ["kopi-dingin-hazelnut-latte", "minuman-panas-hot-hazelnut-latte"],
  ["kopi-dingin-caramel-latte", "minuman-panas-hot-caramel-latte"],
  ["kopi-dingin-coconut-latte", "minuman-panas-hot-coconut-latte"],
  ["kopi-dingin-vanilla-latte", "minuman-panas-hot-vanilla-latte"],
  ["kopi-dingin-tiramisu-latte", "minuman-panas-hot-tiramisu-latte"],
  ["kopi-dingin-pandan-latte", "minuman-panas-hot-pandan-latte"],
  ["kopi-dingin-coconut-sugar-latte", "minuman-panas-hot-coconut-sugar-latte"],
  ["non-kopi-ice-chocolate", "minuman-panas-hot-chocolate"],
  ["non-kopi-ice-red-velvet-latte", "minuman-panas-hot-red-velvet"],
  ["non-kopi-ice-green-matcha-latte", "minuman-panas-hot-green-matcha"],
];

/**
 * Kartu besar di mosaik, sesuai urutan tampil. `cup` adalah foto cangkir tanpa
 * latar untuk sajian dingin (trio yang sama dengan CoffeeFlavors di beranda).
 */
export const BIG_CARDS: ReadonlyArray<{ id: string; cup?: CupImage }> = [
  {
    id: "kopi-dingin-americano",
    cup: { src: "/images/menu/cup-americano.webp", width: 627, height: 1100 },
  },
  {
    id: "kopi-dingin-caramel-latte",
    cup: {
      src: "/images/menu/cup-caramel-latte.webp",
      width: 609,
      height: 1100,
    },
  },
  {
    id: "kopi-dingin-cafe-latte",
    cup: { src: "/images/menu/cup-cafe-latte.webp", width: 659, height: 1100 },
  },
  { id: "non-kopi-ice-chocolate" },
  { id: "non-kopi-ice-green-matcha-latte" },
];

/** Tambahan yang ditawarkan di akhir section Kopi; harga dibaca dari katalog. */
const ADD_ONS: ReadonlyArray<{ id: string; label: string }> = [
  { id: "tambahan-extra-shoot-espresso", label: "Extra shot espresso" },
  { id: "tambahan-gula-aren", label: "Gula aren" },
  { id: "tambahan-vanilla-ice-cream", label: "Es krim" },
];

const SMALL_TILES_PER_BIG = 4;
const KNOWN = new Set([
  "kopi-dingin",
  "minuman-panas",
  "non-kopi",
  "makanan",
  "camilan",
  "tambahan",
]);

/** "Ice Chocolate" → "Chocolate". "Iced Tea" tetap, karena itu nama minumannya. */
export const displayName = (name: string) => name.replace(/^(Hot|Ice)\s+/, "");

const haystack = (...parts: Array<string | undefined>) =>
  parts
    .filter((part): part is string => Boolean(part))
    .join(" ")
    .toLocaleLowerCase("id");

const listed = (items: MenuItem[], ...keywords: string[]): ListedItem[] =>
  items.map((item) => ({
    item,
    search: haystack(item.name, ...item.tags, ...keywords),
  }));

/** Kartu besar disisipkan tiap empat ubin kecil, bergantian kiri dan kanan. */
function mosaic(cards: DrinkCard[]): DrinkCard[] {
  const big = BIG_CARDS.flatMap(({ id, cup }) => {
    const card = cards.find((entry) => entry.key === id);
    return card ? [{ card, cup }] : [];
  }).map(({ card, cup }, index): DrinkCard => ({
    ...card,
    big: {
      side: index % 2 ? "right" : "left",
      ...(cup && card.iced ? { cup } : {}),
    },
  }));
  const small = cards.filter(
    (card) => !big.some((entry) => entry.key === card.key),
  );
  const out: DrinkCard[] = [];
  for (const card of big)
    out.push(card, ...small.splice(0, SMALL_TILES_PER_BIG));
  return out.concat(small);
}

export function buildMenuSections(
  categories: MenuCategory[],
  featuredIds: string[] = [],
): MenuSection[] {
  const category = (id: string) => categories.find((entry) => entry.id === id);
  const itemsOf = (id: string) => category(id)?.items ?? [];
  const byId = new Map(
    categories.flatMap((entry) => entry.items).map((item) => [item.id, item]),
  );
  const hotOf = new Map<string, string>(SERVING_PAIRS);
  const signatureId = featuredIds[0];
  // Item hangat yang sudah menjadi sisi "Hot" sebuah kartu tidak tampil dua kali.
  const paired = new Set<string>();
  for (const [iced, hot] of SERVING_PAIRS)
    if (byId.has(iced) && byId.has(hot)) paired.add(hot);
  const hotOnly = itemsOf("minuman-panas").filter(
    (item) => !paired.has(item.id),
  );
  const isNonCoffee = (item: MenuItem) => item.tags.includes("Non Coffee");

  const drinks = (
    iced: MenuItem[],
    hot: MenuItem[],
    ...keywords: string[]
  ): DrinkCard[] => {
    const cards = [
      ...iced.map((item) => ({
        iced: item,
        hot: byId.get(hotOf.get(item.id) ?? ""),
      })),
      ...hot.map((item) => ({ iced: undefined, hot: item })),
    ].map(({ iced: cold, hot: warm }): DrinkCard => {
      const first = (cold ?? warm) as MenuItem;
      const name = displayName(first.name);
      return {
        key: first.id,
        name,
        ...(cold ? { iced: cold } : {}),
        ...(warm ? { hot: warm } : {}),
        signature:
          signatureId !== undefined &&
          (cold?.id === signatureId || warm?.id === signatureId),
        search: haystack(
          name,
          cold?.name,
          warm?.name,
          ...(cold?.tags ?? []),
          ...(warm?.tags ?? []),
          ...keywords,
        ),
      };
    });
    // Menu signature tampil lebih dulu; sisanya mengikuti urutan dari API.
    return mosaic([
      ...cards.filter((card) => card.signature),
      ...cards.filter((card) => !card.signature),
    ]);
  };

  const extras = itemsOf("tambahan");
  const coffee = drinks(
    itemsOf("kopi-dingin"),
    hotOnly.filter((item) => !isNonCoffee(item)),
    "kopi",
  );
  const nonCoffee = drinks(
    itemsOf("non-kopi"),
    hotOnly.filter(isNonCoffee),
    "minuman",
  );
  const sections: MenuSection[] = [
    {
      id: "kopi",
      kind: "tiles",
      label: "Kopi",
      description: "Dingin atau hangat, satu kartu untuk dua sajian.",
      count: coffee.length,
      cards: coffee,
      zone: true,
      band: false,
      addOns: ADD_ONS.flatMap(({ id, label }) => {
        const item = extras.find((entry) => entry.id === id);
        return item ? [{ id, label, price: item.price }] : [];
      }),
    },
    {
      id: "non-kopi",
      kind: "tiles",
      label: category("non-kopi")?.label ?? "Non Coffee",
      description: category("non-kopi")?.description ?? "",
      count: nonCoffee.length,
      cards: nonCoffee,
      zone: false,
      band: true,
      addOns: [],
    },
    {
      id: "makanan",
      kind: "list",
      label: category("makanan")?.label ?? "Makanan",
      description: category("makanan")?.description ?? "",
      count: itemsOf("makanan").length,
      items: listed(itemsOf("makanan"), "makan"),
      flip: false,
      ring: true,
    },
    {
      id: "camilan",
      kind: "list",
      label: category("camilan")?.label ?? "Snacks",
      description: category("camilan")?.description ?? "",
      count: itemsOf("camilan").length,
      items: listed(itemsOf("camilan"), "camilan"),
      flip: true,
      ring: false,
    },
    {
      id: "tambahan",
      kind: "extras",
      label: "Tambahan",
      description: category("tambahan")?.description ?? "",
      count: extras.length,
      items: listed(extras, "tambahan extra"),
    },
    // Kategori baru dari katalog tetap tampil walau belum punya tata letak khusus.
    ...categories
      .filter((entry) => !KNOWN.has(entry.id))
      .map((entry): MenuSection => {
        const base = {
          id: entry.id,
          label: entry.label,
          description: entry.description,
          count: entry.items.length,
          items: listed(entry.items, entry.label),
        };
        return entry.items.some((item) => item.photo)
          ? { ...base, kind: "list", flip: false, ring: false }
          : { ...base, kind: "extras" };
      }),
  ];
  return sections.filter((section) => section.count > 0);
}

/** Semua item katalog yang diwakili sebuah section, untuk pemeriksaan dan test. */
export function sectionItems(section: MenuSection): MenuItem[] {
  return section.kind === "tiles"
    ? section.cards.flatMap((card) =>
        [card.iced, card.hot].filter((item): item is MenuItem => Boolean(item)),
      )
    : section.items.map((entry) => entry.item);
}
