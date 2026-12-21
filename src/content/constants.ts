export const TREN_URL = "https://trenworld.com/";

export type OnlineOrderPlatform = {
  id: "grabfood" | "shopeefood";
  name: string;
  /** Link toko Tentang Kopi di aplikasi. `null` = belum diisi, kartu disembunyikan. */
  url: string | null;
  color: string;
};

// Isi dengan link "Bagikan" toko dari aplikasi GrabFood / ShopeeFood.
// Band "Pesan antar" hanya tampil untuk platform yang link-nya sudah diisi.
export const ONLINE_ORDER_PLATFORMS: OnlineOrderPlatform[] = [
  {
    id: "grabfood",
    name: "GrabFood",
    url: "https://app.grab.com/s/Pc6Iq1Y5",
    color: "#00b14f",
  },
  { id: "shopeefood", name: "ShopeeFood", url: null, color: "#ee4d2d" },
];
