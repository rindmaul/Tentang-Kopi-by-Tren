import { categories } from "./site";

export const meetingPackage = {
  floor: 3,
  price: 500_000,
  hours: 2,
  // Batas atas piring platter. User boleh mengurangi, maksimal 3.
  platters: 3,
  // Makanan berat: minimal 1 sudah otomatis terpilih dari riceOptions.
  riceMin: 1,
  drinks: 5,
  maxGuests: 25,
  paymentMinutes: 15,
  maxExtraPerItem: 20,
};

// Jam buka per hari (0 = Minggu), mengikuti site.hours.
export const openingHours: Record<number, [open: number, close: number]> = {
  0: [8, 21],
  1: [10, 21],
  2: [10, 21],
  3: [10, 21],
  4: [10, 21],
  5: [10, 22],
  6: [8, 22],
};

export const rooms = [
  { id: "indoor", label: "Ruang indoor" },
  { id: "outdoor", label: "Ruang outdoor" },
] as const;
export type RoomId = (typeof rooms)[number]["id"];

export const purposes = [
  "Rapat / meeting",
  "Presentasi / seminar",
  "Gathering / arisan",
  "Ulang tahun / perayaan",
  "Lainnya",
];

export const tableLayouts = [
  "Latter U",
  "Boardroom",
  "Parallel",
  "Classroom",
];

const byId = (id: string) => {
  const category = categories.find((c) => c.id === id);
  if (!category) throw new Error(`Kategori menu tidak ditemukan: ${id}`);
  return category;
};

// Satu piring platter sudah mencakup keempat camilan, jadi bukan menu terpisah.
export const platterContents = [
  "French fries",
  "Sausage",
  "Chiken Wings",
  "Nuggets",
] as const;

export const platterOptions = [
  {
    id: "platter",
    name: "Platter",
    note: platterContents.join(" · "),
    price: 0,
  },
];

// Makanan berat yang sudah termasuk paket, user memilih minimal satu.
export const riceOptions = [
  { id: "rice-nasi-goreng", name: "Nasi Goreng", price: 0 },
  { id: "rice-nasi-ayam-sambal-hijau", name: "Nasi Ayam Sambal Hijau", price: 0 },
];

export const drinkGroups = ["kopi-dingin", "minuman-panas", "non-kopi"].map(
  byId,
);

// Menu tambahan di luar paket. Item dengan rentang harga (maxPrice) dilewati
// karena totalnya tidak bisa dihitung otomatis; saat ini semua item fixed.
export const extraGroups = [
  "makanan",
  "camilan",
  "kopi-dingin",
  "minuman-panas",
  "non-kopi",
  "tambahan",
].map((id) => {
  const category = byId(id);
  return { ...category, items: category.items.filter((i) => !i.maxPrice) };
});
