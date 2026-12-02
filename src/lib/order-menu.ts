// Menu untuk halaman pesan per meja. Murni (hanya impor tipe) supaya bisa
// dipakai klien dan test Node. Pengelompokan dingin/hangat mengikuti
// `buildMenuSections`, sumber yang sama dengan halaman /menu.
import type { MenuSection } from "@/content/menu-layout";
import type { MenuCategory, MenuItem } from "@/content/types";

export type Serving = "dingin" | "hangat";

export type OrderOption = { serving: Serving | null; item: MenuItem };

export type OrderCard = {
  /** Id item pertama pada kartu; stabil untuk DOM dan React. */
  key: string;
  name: string;
  options: OrderOption[];
  signature: boolean;
  /** Minuman punya catatan untuk barista, makanan untuk dapur. */
  kind: "drink" | "food" | "extra";
  search: string;
};

export type OrderSection = {
  id: string;
  label: string;
  description: string;
  cards: OrderCard[];
};

export const SERVING_LABEL: Record<Serving, string> = {
  dingin: "Dingin",
  hangat: "Hangat",
};

const FOOD = new Set(["makanan", "camilan"]);

const orderable = (item: MenuItem) => item.maxPrice === undefined;

/**
 * Menyusun kartu pesanan per section. Item dengan rentang harga dilewati:
 * server menolaknya, jadi pesannya di kasir.
 */
export function buildOrderMenu(
  sections: MenuSection[],
  categories: MenuCategory[],
): OrderSection[] {
  // Mosaik /menu menyelipkan kartu besar; daftar pesan kembali ke urutan katalog.
  const rank = new Map(
    categories
      .flatMap((category) => category.items)
      .map((item, index) => [item.id, index]),
  );
  const order = (card: OrderCard) =>
    card.signature ? -1 : (rank.get(card.key) ?? Number.MAX_SAFE_INTEGER);

  return sections
    .map((section): OrderSection => {
      const cards: OrderCard[] = [];
      if (section.kind === "tiles") {
        for (const card of section.cards) {
          const servings: [Serving, MenuItem | undefined][] = [
            ["dingin", card.iced],
            ["hangat", card.hot],
          ];
          const available = servings.filter(
            (entry): entry is [Serving, MenuItem] =>
              entry[1] !== undefined && orderable(entry[1]),
          );
          const first = available[0];
          if (!first) continue;
          cards.push({
            key: first[1].id,
            name: card.name,
            options: available.map(([serving, item]) => ({
              // Label sajian hanya berguna bila ada yang dipilih.
              serving: available.length > 1 ? serving : null,
              item,
            })),
            signature: card.signature,
            kind: "drink",
            search: card.search,
          });
        }
      } else {
        for (const { item, search } of section.items) {
          if (!orderable(item)) continue;
          cards.push({
            key: item.id,
            name: item.name,
            options: [{ serving: null, item }],
            signature: false,
            kind:
              section.kind === "extras"
                ? "extra"
                : FOOD.has(item.categoryId)
                  ? "food"
                  : "drink",
            search: `${search} ${(item.description ?? "").toLocaleLowerCase("id")}`,
          });
        }
      }
      return {
        id: section.id,
        label: section.label,
        description: section.description,
        cards: cards.sort((a, b) => order(a) - order(b)),
      };
    })
    .filter((section) => section.cards.length > 0);
}

/** Section yang cocok dengan kata kunci; semua kata harus ada. */
export function searchOrderMenu(
  sections: OrderSection[],
  query: string,
): OrderSection[] {
  const words = query.trim().toLocaleLowerCase("id").split(/\s+/);
  if (words.length === 1 && words[0] === "") return sections;
  return sections
    .map((section) => ({
      ...section,
      cards: section.cards.filter((card) => {
        const text = `${card.name.toLocaleLowerCase("id")} ${card.search}`;
        return words.every((word) => text.includes(word));
      }),
    }))
    .filter((section) => section.cards.length > 0);
}

/** Indeks semua item yang bisa dipesan, untuk menghitung harga keranjang. */
export function orderItems(categories: MenuCategory[]): Map<string, MenuItem> {
  return new Map(
    categories
      .flatMap((category) => category.items)
      .filter(orderable)
      .map((item) => [item.id, item]),
  );
}

/** Contoh isi catatan sesuai jenis menunya. */
export function notePlaceholder(card: OrderCard, option: OrderOption): string {
  const name = option.item.name;
  if (/indomie/i.test(name))
    return "Tulis varian Indomie, mis. goreng atau kuah";
  if (/pastry/i.test(name)) return "Tulis pastry yang kamu mau";
  if (card.kind === "food") return "Mis. tidak pedas, saus dipisah";
  const hot =
    option.serving === "hangat" || option.item.categoryId === "minuman-panas";
  return hot ? "Mis. kurang manis" : "Mis. es sedikit, kurang manis";
}
