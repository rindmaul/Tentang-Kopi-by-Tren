import { type MenuCategory, type MenuItem } from "@/content/site";
import {
  drinkGroups,
  extraGroups,
  meetingPackage,
  openingHours,
  platterOptions,
  purposes,
  riceOptions,
  rooms,
  tableLayouts,
  type RoomId,
} from "@/content/reservation";

export type Step = "schedule" | "details" | "review" | "done";
export type Counts = Record<string, number>;
export type Picked = { name: string; qty: number };
export type Extra = Picked & { price: number };
export type Draft = {
  date: string;
  start: number | null;
  name: string;
  phone: string;
  org: string;
  purpose: string;
  guests: number;
  layout: string;
  room: RoomId;
  notes: string;
  platters: Counts;
  rice: Counts;
  drinks: Counts;
  extras: Counts;
};
export type Booking = {
  code: string;
  token: string;
  date: string;
  start: number;
  name: string;
  phone: string;
  org: string;
  purpose: string;
  guests: number;
  layout: string;
  room: RoomId;
  notes: string;
  platters: Picked[];
  rice: Picked[];
  drinks: Picked[];
  extras: Extra[];
  total: number;
  paidAt?: string;
};
export type DetailField = "name" | "phone" | "platters" | "rice" | "drinks";

export const emptyDraft: Draft = {
  date: "",
  start: null,
  name: "",
  phone: "",
  org: "",
  purpose: purposes[0],
  guests: 10,
  layout: tableLayouts[0],
  room: "indoor",
  notes: "",
  platters: { [platterOptions[0].id]: meetingPackage.platters },
  // Makanan berat sudah otomatis terpilih minimal satu sesuai syarat paket.
  rice: { [riceOptions[0].id]: meetingPackage.riceMin },
  drinks: {},
  extras: {},
};

const pad = (n: number) => String(n).padStart(2, "0");
export const isoDate = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};
export const addDays = (iso: string, days: number) => {
  const d = parseDate(iso);
  d.setDate(d.getDate() + days);
  return isoDate(d);
};
// Reservasi bisa dibuat untuk H-1 sampai 60 hari ke depan.
export const bookingWindow = (today: string) => ({
  min: addDays(today, 1),
  max: addDays(today, 60),
});
export const longDate = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(parseDate(iso));
export const shortDate = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(parseDate(iso));
const hourLabel = (h: number) => `${pad(h)}.00`;
export const timeRange = (start: number) =>
  `${hourLabel(start)}–${hourLabel(start + meetingPackage.hours)}`;
export const startOptions = (date: string) => {
  if (!date) return [];
  const [open, close] = openingHours[parseDate(date).getDay()];
  return Array.from(
    { length: close - meetingPackage.hours - open + 1 },
    (_, i) => open + i,
  );
};
export const roomLabel = (id: RoomId) => rooms.find((r) => r.id === id)!.label;

export const total = (counts: Counts) =>
  Object.values(counts).reduce((sum, n) => sum + n, 0);
export const groupCount = (group: MenuCategory, counts: Counts) =>
  group.items.reduce((sum, i) => sum + (counts[i.id] ?? 0), 0);

// Nama menu yang sama di dua kategori (mis. Americano) diberi label kategori.
const labelled = (groups: MenuCategory[]) =>
  groups.flatMap((group) =>
    group.items.map((item) => ({
      ...item,
      label:
        groups.filter((g) => g.items.some((i) => i.name === item.name)).length >
        1
          ? `${item.name} (${group.label})`
          : item.name,
    })),
  );
const drinkItems = labelled(drinkGroups);
const extraItems = labelled(extraGroups);
const picked = (items: (MenuItem & { label?: string })[], counts: Counts) =>
  items
    .filter((item) => counts[item.id])
    .map((item) => ({ name: item.label ?? item.name, qty: counts[item.id] }));
export const pickedPlatters = (counts: Counts) =>
  picked(platterOptions, counts);
export const pickedRice = (counts: Counts) => picked(riceOptions, counts);
export const pickedDrinks = (counts: Counts) => picked(drinkItems, counts);
export const pickedExtras = (counts: Counts): Extra[] =>
  extraItems
    .filter((item) => counts[item.id])
    .map((item) => ({
      name: item.label,
      qty: counts[item.id],
      price: item.price,
    }));
export const extrasTotal = (extras: Extra[]) =>
  extras.reduce((sum, e) => sum + e.price * e.qty, 0);
export const listLabel = (items: Picked[]) =>
  items.map((i) => `${i.qty}× ${i.name}`).join(", ") || "—";

// Nomor WhatsApp disimpan tanpa awalan 0/62, mis. "81234567890".
export const normalizePhone = (raw: string) => {
  const digits = raw.replace(/\D/g, "").replace(/^(62|0)/, "");
  return /^8\d{8,12}$/.test(digits) ? digits : null;
};
export const formatPhone = (digits: string) =>
  `+62 ${digits.slice(0, 3)} ${digits.slice(3, 7)} ${digits.slice(7)}`.trim();

export function validateDetails(draft: Draft) {
  const errors: Partial<Record<DetailField, string>> = {};
  if (draft.name.trim().length < 3) errors.name = "Isi nama lengkap.";
  if (!normalizePhone(draft.phone))
    errors.phone = "Isi nomor WhatsApp yang valid, misalnya 812 3456 7890.";
  if (total(draft.platters) > meetingPackage.platters)
    errors.platters = `Maksimal ${meetingPackage.platters} piring platter.`;
  if (total(draft.rice) < meetingPackage.riceMin)
    errors.rice = "Pilih minimal 1 makanan berat.";
  if (total(draft.drinks) !== meetingPackage.drinks)
    errors.drinks = `Pilih tepat ${meetingPackage.drinks} minuman.`;
  return errors;
}

export function generateToken() {
  const alphabet =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = crypto.getRandomValues(new Uint8Array(40));
  return Array.from(bytes, (n) => alphabet[n % alphabet.length]).join("");
}

export function createBooking(draft: Draft): Booking {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(3));
  const [, month, day] = draft.date.split("-");
  const extras = pickedExtras(draft.extras);
  return {
    code: `TK-${month}${day}-${Array.from(bytes, (n) => alphabet[n % alphabet.length]).join("")}`,
    token: generateToken(),
    date: draft.date,
    start: draft.start!,
    name: draft.name.trim(),
    phone: formatPhone(normalizePhone(draft.phone)!),
    org: draft.org.trim(),
    purpose: draft.purpose,
    guests: draft.guests,
    layout: draft.layout,
    room: draft.room,
    notes: draft.notes.trim(),
    platters: pickedPlatters(draft.platters),
    rice: pickedRice(draft.rice),
    drinks: pickedDrinks(draft.drinks),
    extras,
    total: meetingPackage.price + extrasTotal(extras),
  };
}

// File kalender .ics; WIB = UTC+7 sepanjang tahun.
export function calendarFile(booking: Booking, address: string) {
  const [y, m, d] = booking.date.split("-").map(Number);
  const utc = (date: Date) =>
    date
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}/, "");
  const stamp = (hour: number) =>
    utc(new Date(Date.UTC(y, m - 1, d, hour - 7)));
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Tentang Kopi by TREN//Reservasi//ID",
    "BEGIN:VEVENT",
    `UID:${booking.code}@tentangkopi`,
    `DTSTAMP:${utc(new Date(booking.paidAt ?? Date.now()))}`,
    `DTSTART:${stamp(booking.start)}`,
    `DTEND:${stamp(booking.start + meetingPackage.hours)}`,
    `SUMMARY:Meeting Area Lantai ${meetingPackage.floor} · Tentang Kopi by TREN`,
    `DESCRIPTION:Kode reservasi ${booking.code}`,
    `LOCATION:${address.replace(/,/g, "\\,")}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

// Reservasi terakhir disimpan di browser karena situs ini belum punya backend.
const STORAGE_KEY = "tentang-kopi:reservasi-v2";
const STORAGE_EVENT = "tentang-kopi:reservasi";
export const subscribeStorage = (onChange: () => void) => {
  window.addEventListener("storage", onChange);
  window.addEventListener(STORAGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(STORAGE_EVENT, onChange);
  };
};
export const readStorage = () => {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
};
export const saveBooking = (booking: Booking) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(booking));
    window.dispatchEvent(new Event(STORAGE_EVENT));
  } catch {}
};
