import type { MenuItem } from "./types";

export const rupiah = (amount: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);

const thousands = (price: number) =>
  new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(
    price / 1000,
  );

/** Harga ringkas dalam ribuan, mis. `7K` atau `21,5K`. */
export const shortPrice = (price: number) => `${thousands(price)}K`;

export const menuPrice = (item: MenuItem) =>
  `${thousands(item.price)}${item.maxPrice ? `–${thousands(item.maxPrice)}` : ""}K`;

/** Harga lengkap untuk pembaca layar, mis. `Rp 15.000 sampai Rp 20.000`. */
export const spokenPrice = (item: MenuItem) =>
  `${rupiah(item.price)}${item.maxPrice ? ` sampai ${rupiah(item.maxPrice)}` : ""}`;
