import type { MenuItem } from "./types";

export const rupiah = (amount: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);

export const menuPrice = (item: MenuItem) => {
  const format = (price: number) =>
    new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(
      price / 1000,
    );
  return `${format(item.price)}${item.maxPrice ? `–${format(item.maxPrice)}` : ""}K`;
};
