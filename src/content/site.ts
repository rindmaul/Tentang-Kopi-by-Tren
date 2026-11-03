import menuData from "./menu.json";

// Nomor WhatsApp admin, format 62… tanpa spasi (mis. "6281234567890").
// Dipakai untuk tombol kontak sekaligus penerima notifikasi booking (Fonnte).
const whatsappNumber = null as string | null;

export const site = {
  name: "Tentang Kopi by TREN",
  address:
    "Ruko Allerton Lane Blok CCI No.02, Sawah Lima, Ciputat, Serua Indah, Tangerang Selatan, Banten 15413, Indonesia.",
  instagram: "https://www.instagram.com/tentangkopibytren/",
  whatsappNumber,
  whatsapp: whatsappNumber ? `https://wa.me/${whatsappNumber}` : null,
  tren: "https://trenworld.com/",
  maps: null as string | null,
  hours: [
    ["Senin–Kamis", "10.00–21.00"],
    ["Jumat", "10.00–22.00"],
    ["Sabtu", "08.00–22.00"],
    ["Minggu", "08.00–21.00"],
  ],
};
export type MenuItem = {
  id: string;
  name: string;
  price: number;
  maxPrice?: number;
  // Keterangan isi / catatan singkat, tampil di bawah nama.
  note?: string;
};
export type MenuCategory = { id: string; label: string; items: MenuItem[] };
export const categories: MenuCategory[] = menuData;
export const featuredIds = [
  "kopi-dingin-palm-sugar-coffee-latte",
  "makanan-nasi-ayam-lombok-ijo",
  "non-kopi-ice-chocolate",
];
export const featured = featuredIds.map((id) => {
  const item = categories
    .flatMap((c) => c.items)
    .find((item) => item.id === id);
  if (!item) throw new Error(`Menu unggulan tidak ditemukan: ${id}`);
  return item;
});
export const rupiah = (amount: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
