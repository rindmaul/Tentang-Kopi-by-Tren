import { categories } from "./site";

export const meetingPackage = {
  floor: 3,
  price: 500_000,
  hours: 3,
  platters: 3,
  drinks: 5,
  maxGuests: 25,
  paymentMinutes: 15,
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
  "Rapat",
  "Presentasi",
  "Gathering",
  "Arisan",
  "Ulang tahun",
  "Lainnya",
];

const byId = (id: string) => {
  const category = categories.find((c) => c.id === id);
  if (!category) throw new Error(`Kategori menu tidak ditemukan: ${id}`);
  return category;
};
export const platterOptions = byId("camilan").items;
export const drinkGroups = ["kopi-dingin", "minuman-panas", "non-kopi"].map(
  byId,
);
