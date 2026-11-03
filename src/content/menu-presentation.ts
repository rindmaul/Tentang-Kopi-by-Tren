import { categories, type MenuItem } from "./site";

export type MenuPhoto = { src: string; tile?: number };
type Detail = [description: string, atlas: string, tile: number];

// Editorial descriptions and illustrative images; the workbook contains names and prices only.
const details: Record<string, Detail> = {
  "kopi-dingin-americano": [
    "Kopi hitam dingin dengan karakter yang tegas.",
    "iced",
    0,
  ],
  "kopi-dingin-cafe-latte": [
    "Kopi susu lembut untuk jeda di tengah hari.",
    "iced",
    1,
  ],
  "kopi-dingin-cappuccino": [
    "Kopi susu dingin dengan sentuhan foam.",
    "iced",
    2,
  ],
  "kopi-dingin-dolce-latte": [
    "Kopi susu dengan karakter manis dan creamy.",
    "iced",
    3,
  ],
  "kopi-dingin-affogato": [
    "Pertemuan espresso hangat dan es krim yang lembut.",
    "iced",
    4,
  ],
  "kopi-dingin-hazelnut-latte": ["Kopi susu dengan aroma hazelnut.", "iced", 5],
  "kopi-dingin-caramel-latte": [
    "Kopi susu dengan sentuhan manis karamel.",
    "iced",
    6,
  ],
  "kopi-dingin-coconut-latte": ["Kopi susu dengan nuansa kelapa.", "iced", 7],
  "kopi-dingin-vanilla-latte": [
    "Kopi susu dengan aroma vanila yang lembut.",
    "iced",
    8,
  ],
  "kopi-dingin-tiramisu-latte": [
    "Kopi susu dengan cita rasa tiramisu.",
    "flavors",
    0,
  ],
  "kopi-dingin-pandan-latte": ["Kopi susu dengan aroma pandan.", "flavors", 1],
  "kopi-dingin-coconut-sugar-latte": [
    "Kopi susu dengan manis khas gula kelapa.",
    "flavors",
    2,
  ],
  "kopi-dingin-mochaccino": [
    "Perpaduan rasa kopi, cokelat, dan susu.",
    "flavors",
    3,
  ],
  "kopi-dingin-palm-sugar-coffee-latte": [
    "Kopi susu dengan sentuhan manis gula aren.",
    "signature",
    -1,
  ],
  "kopi-dingin-ice-avocado-coffee-latte": [
    "Kopi susu dingin dengan alpukat yang lembut.",
    "iced",
    0,
  ],
  "kopi-dingin-ice-coffee-matcha-latte": [
    "Perpaduan kopi dan matcha dalam sajian dingin.",
    "flavors",
    0,
  ],
  "minuman-panas-espresso": [
    "Kopi pekat dengan karakter yang tegas.",
    "hot",
    0,
  ],
  "minuman-panas-double-espresso": [
    "Dua shot espresso untuk rasa kopi lebih intens.",
    "hot",
    1,
  ],
  "minuman-panas-americano": [
    "Kopi hitam hangat untuk dinikmati perlahan.",
    "hot",
    2,
  ],
  "minuman-panas-cafe-latte": ["Kopi dan susu hangat yang lembut.", "hot", 3],
  "minuman-panas-cappuccino": ["Kopi hangat dengan susu dan foam.", "hot", 4],
  "minuman-panas-hot-hazelnut-latte": [
    "Latte hangat dengan aroma hazelnut.",
    "hot",
    5,
  ],
  "minuman-panas-hot-caramel-latte": [
    "Latte hangat dengan sentuhan karamel.",
    "hot",
    6,
  ],
  "minuman-panas-hot-coconut-latte": [
    "Latte hangat dengan nuansa kelapa.",
    "hot",
    7,
  ],
  "minuman-panas-hot-vanilla-latte": [
    "Latte hangat dengan aroma vanila.",
    "hot",
    8,
  ],
  "minuman-panas-hot-tiramisu-latte": [
    "Latte hangat bercita rasa tiramisu.",
    "flavors",
    7,
  ],
  "minuman-panas-hot-pandan-latte": [
    "Latte hangat dengan aroma pandan.",
    "flavors",
    8,
  ],
  "minuman-panas-hot-coconut-sugar-latte": [
    "Latte hangat dengan manis khas gula kelapa.",
    "hot",
    3,
  ],
  "minuman-panas-hot-chocolate": [
    "Cokelat hangat untuk menemani waktu santai.",
    "flavors",
    4,
  ],
  "minuman-panas-hot-red-velvet": [
    "Red velvet hangat dengan rasa yang lembut.",
    "flavors",
    5,
  ],
  "minuman-panas-hot-green-matcha": [
    "Matcha hangat dengan karakter teh hijau.",
    "flavors",
    6,
  ],
  "minuman-panas-hot-sweety-americano": [
    "Kopi hitam hangat dengan sentuhan manis.",
    "hot",
    2,
  ],
  "non-kopi-orange-squash": [
    "Minuman soda dengan rasa jeruk yang segar.",
    "non-coffee",
    0,
  ],
  "non-kopi-strawberry-squash": [
    "Kesegaran soda dengan rasa stroberi.",
    "non-coffee",
    1,
  ],
  "non-kopi-melon-squash": ["Minuman soda dengan rasa melon.", "non-coffee", 2],
  "non-kopi-lychee-squash": ["Minuman soda dengan rasa leci.", "non-coffee", 3],
  "non-kopi-cocopandan-squash": [
    "Kesegaran soda dengan rasa cocopandan.",
    "non-coffee",
    4,
  ],
  "non-kopi-iced-tea": [
    "Teh dingin untuk menyegarkan harimu.",
    "non-coffee",
    5,
  ],
  "non-kopi-orange-juice": [
    "Minuman jeruk dengan rasa manis dan segar.",
    "non-coffee",
    6,
  ],
  "non-kopi-ice-chocolate": [
    "Minuman cokelat dingin yang lembut.",
    "non-coffee",
    7,
  ],
  "non-kopi-ice-red-velvet-latte": [
    "Red velvet latte dingin untuk pencinta rasa manis.",
    "non-coffee",
    8,
  ],
  "non-kopi-ice-green-matcha-latte": [
    "Matcha dan susu dalam sajian dingin.",
    "snacks",
    0,
  ],
  "makanan-indomie-varian-telur": [
    "Pilihan Indomie dengan tambahan telur.",
    "food",
    0,
  ],
  "makanan-indomie-varian": [
    "Pilihan Indomie untuk menemani waktu santai.",
    "food",
    1,
  ],
  "makanan-doubel-indomie-varian": ["Dua porsi Indomie pilihanmu.", "food", 1],
  "makanan-doubel-indomie-varian-telur": [
    "Dua porsi Indomie dengan tambahan telur.",
    "food",
    0,
  ],
  "makanan-nasi-goreng-jawa": [
    "Nasi goreng dengan cita rasa khas Jawa.",
    "food",
    2,
  ],
  "makanan-nasi-goreng-kecombrang": [
    "Nasi goreng dengan aroma khas kecombrang.",
    "food",
    2,
  ],
  "makanan-bakso-tulang-rangu": [
    "Bakso tulang rangu untuk teman makan siang.",
    "food",
    3,
  ],
  "makanan-nasi-ayam-penut": [
    "Sajian nasi dan ayam untuk waktu makanmu.",
    "food",
    3,
  ],
  "makanan-nasi-ayam-lombok-ijo": [
    "Nasi ayam dengan sentuhan lombok ijo.",
    "food",
    4,
  ],
  "makanan-nasi-ayam-pedas": [
    "Sajian nasi ayam untuk pencinta rasa pedas.",
    "food",
    5,
  ],
  "makanan-chiken-katsu": [
    "Sajian chicken katsu dengan lapisan renyah.",
    "food",
    6,
  ],
  "camilan-french-fries": ["Kentang goreng untuk teman berbincang.", "food", 7],
  "camilan-fried-sausage": ["Sosis goreng untuk camilan santai.", "food", 8],
  "camilan-paket-fried-sausage": ["Pilihan paket sosis goreng.", "food", 8],
  "camilan-chiken-wings": ["Sayap ayam untuk menemani minumanmu.", "snacks", 1],
  "camilan-plater": ["Pilihan camilan dalam satu sajian.", "snacks", 2],
  "camilan-dimsum": ["Dimsum untuk teman jeda sore.", "snacks", 3],
  "camilan-varian-pastry": [
    "Pilihan pastry untuk teman secangkir kopi.",
    "snacks",
    4,
  ],
  "camilan-pisang-goreng-krispi": [
    "Pisang goreng dengan lapisan renyah.",
    "snacks",
    5,
  ],
};

export const categoryNotes: Record<string, string> = {
  "kopi-dingin": "Dingin, lembut, dan penuh pilihan rasa.",
  "minuman-panas": "Secangkir hangat untuk dinikmati perlahan.",
  "non-kopi": "Segar dan manis, dengan caranya sendiri.",
  makanan: "Dari jeda singkat sampai waktu makan siang.",
  camilan: "Teman kecil untuk percakapan yang panjang.",
  tambahan: "Lengkapi pilihanmu, sesuai selera.",
};

export function menuPresentation(item: MenuItem, categoryId: string) {
  const detail = details[item.id];
  if (!detail) {
    if (categoryId !== "tambahan")
      throw new Error(`Missing menu presentation: ${item.id}`);
    return { description: "", photo: null, tags: ["Tambahan"] };
  }
  const [description, atlas, tile] = detail;
  const photo: MenuPhoto = {
    src: `/images/menu/${atlas}.webp`,
    ...(tile >= 0 ? { tile } : {}),
  };
  const isCoffee =
    categoryId === "kopi-dingin" ||
    (categoryId === "minuman-panas" &&
      !/chocolate|red-velvet|matcha/.test(item.id));
  const tags =
    categoryId === "kopi-dingin"
      ? ["Iced", "Coffee"]
      : categoryId === "minuman-panas"
        ? ["Hot", isCoffee ? "Coffee" : "Non Coffee"]
        : categoryId === "non-kopi"
          ? ["Iced", /squash/.test(item.id) ? "Sparkling" : "Non Coffee"]
          : categoryId === "makanan"
            ? ["Makanan"]
            : ["Snack"];
  if (item.id.endsWith("affogato")) tags.splice(0, 2, "Coffee", "Ice Cream");
  return { description, photo, tags };
}

export const visualMenu = categories.map((category) => ({
  ...category,
  description: categoryNotes[category.id],
  items: category.items.map((item) => ({
    ...item,
    ...menuPresentation(item, category.id),
  })),
}));

export const menuPrice = (item: MenuItem) => {
  const format = (price: number) =>
    new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(
      price / 1000,
    );
  return `${format(item.price)}${item.maxPrice ? `–${format(item.maxPrice)}` : ""}K`;
};
