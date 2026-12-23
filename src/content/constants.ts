export const TREN_URL = "https://trenworld.com/";

export type OnlineOrderPlatform = {
  id: "grabfood" | "shopeefood";
  name: string;
  /** Link toko Tentang Kopi di aplikasi. `null` = belum ada, tombol disembunyikan. */
  url: string | null;
  /** Logo resmi; `null` = tampilkan nama sebagai teks. */
  logo: {
    onLight: string;
    onDark: string;
    width: number;
    height: number;
  } | null;
};

// Isi `url` dengan link "Bagikan" toko dari aplikasi GrabFood / ShopeeFood.
// Logo GrabFood berasal dari Brand Centre GrabMerchant: hijau hanya untuk latar
// terang, putih untuk latar gelap, warna dan bentuknya tidak boleh diubah.
export const ONLINE_ORDER_PLATFORMS: OnlineOrderPlatform[] = [
  {
    id: "grabfood",
    name: "GrabFood",
    url: "https://app.grab.com/s/Pc6Iq1Y5",
    logo: {
      onLight: "/images/partners/grabfood-green.png",
      onDark: "/images/partners/grabfood-white.png",
      width: 697,
      height: 120,
    },
  },
  { id: "shopeefood", name: "ShopeeFood", url: null, logo: null },
];
