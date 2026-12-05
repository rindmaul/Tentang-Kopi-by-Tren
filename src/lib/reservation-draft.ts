import type { Reservation } from "./api-types";

export type Step = "schedule" | "details" | "menu" | "review" | "done";
export type PackageKind = "paid" | "fnb";
export type Counts = Record<string, number>;
export type Picked = { name: string; qty: number };

// Draft adalah satu-satunya data reservasi yang disimpan di browser.
// Harga, kode, dan status pembayaran selalu berasal dari server.
export type Draft = {
  date: string;
  start: number | null;
  name: string;
  phone: string;
  email: string;
  org: string;
  purpose: string;
  guests: number;
  layout: string;
  room: string;
  notes: string;
  platters: number;
  drinks: Counts;
  extras: Counts;
};

export type DetailField =
  | "name"
  | "phone"
  | "email"
  | "layout"
  | "purpose"
  | "platters"
  | "drinks"
  | "notes";

export type Rules = {
  drinks: number;
  platters: number;
  maxExtrasPerItem: number;
  maxGuests: number;
  maxNotes: number;
  /** Ambang belanja F&B; 0 untuk paket berbayar. */
  minSpend: number;
};

export const emptyDraft: Draft = {
  date: "",
  start: null,
  name: "",
  phone: "",
  email: "",
  org: "",
  purpose: "",
  guests: 10,
  layout: "",
  room: "indoor",
  notes: "",
  platters: 0,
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
export const timeRange = (start: number, hours: number) =>
  `${hourLabel(start)}–${hourLabel(start + hours)}`;

// Waktu ISO dari server ditampilkan pada zona bisnis, bukan zona perangkat.
export const jakartaTime = (iso: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    ...options,
  }).format(new Date(iso));

export const jakartaDateISO = (iso: string) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
  return parts;
};

export const total = (counts: Counts) =>
  Object.values(counts).reduce((sum, n) => sum + n, 0);

export const listLabel = (items: Picked[]) =>
  items.map((i) => `${i.qty}× ${i.name}`).join(", ") || "—";

// Nomor WhatsApp disimpan tanpa awalan 0/62, mis. "81234567890".
export const normalizePhone = (raw: string) => {
  const digits = raw.replace(/\D/g, "").replace(/^(62|0)/, "");
  return /^8\d{8,12}$/.test(digits) ? digits : null;
};

export const formatPhone = (digits: string) =>
  `+62 ${digits.slice(0, 3)} ${digits.slice(3, 7)} ${digits.slice(7)}`.trim();

export const isEmail = (raw: string) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(raw.trim());

export function validateDetails(
  draft: Draft,
  rules: Rules,
  packageKind: PackageKind = "paid",
) {
  const errors: Partial<Record<DetailField, string>> = {};
  if (draft.name.trim().length < 3) errors.name = "Isi nama lengkap.";
  if (!normalizePhone(draft.phone))
    errors.phone = "Isi nomor WhatsApp yang valid, misalnya 812 3456 7890.";
  if (!isEmail(draft.email))
    errors.email = "Isi email yang valid untuk menerima bukti reservasi.";
  if (!draft.layout) errors.layout = "Pilih susunan meja.";
  if (!draft.purpose) errors.purpose = "Pilih keperluan reservasi.";
  if (draft.guests < 1 || draft.guests > rules.maxGuests)
    errors.name = errors.name ?? `Jumlah tamu 1–${rules.maxGuests} orang.`;
  if (packageKind === "paid") {
    if (draft.platters < 0 || draft.platters > rules.platters)
      errors.platters = `Maksimal ${rules.platters} piring platter.`;
    if (total(draft.drinks) !== rules.drinks)
      errors.drinks = `Pilih tepat ${rules.drinks} minuman.`;
  }
  if (draft.notes.trim().length > rules.maxNotes)
    errors.notes = `Catatan maksimal ${rules.maxNotes} karakter.`;
  return errors;
}

// --- penyimpanan browser: hanya draft, id reservasi, dan niat idempoten ---

const DRAFT_KEY = "tentang-kopi:draft-v3";
const RESERVATION_KEY = "tentang-kopi:reservation-id-v3";
const IDEM_KEY = "tentang-kopi:idempotency-v3";

const storage = () =>
  typeof window === "undefined" ? null : window.localStorage;

export function readDraft(): Draft | null {
  try {
    const raw = storage()?.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Draft>;
    // Ruang tidak lagi dipilih tamu; semua reservasi memakai area indoor.
    return { ...emptyDraft, ...parsed, room: "indoor" };
  } catch {
    return null;
  }
}

export function saveDraft(draft: Draft) {
  try {
    storage()?.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {}
}

export function clearDraft() {
  try {
    storage()?.removeItem(DRAFT_KEY);
  } catch {}
}

export function readReservationID(): string | null {
  try {
    return storage()?.getItem(RESERVATION_KEY) ?? null;
  } catch {
    return null;
  }
}

export function saveReservationID(id: string) {
  try {
    storage()?.setItem(RESERVATION_KEY, id);
  } catch {}
}

export function clearReservationID() {
  try {
    storage()?.removeItem(RESERVATION_KEY);
  } catch {}
}

// idempotencyKeyFor menghasilkan UUID per niat pembuatan dan menyimpannya
// sebelum request dikirim, sehingga retry memakai kunci yang sama.
export function idempotencyKeyFor(quoteId: string): string {
  try {
    const raw = storage()?.getItem(IDEM_KEY);
    const map: Record<string, string> = raw ? JSON.parse(raw) : {};
    if (map[quoteId]) return map[quoteId];
    const key = crypto.randomUUID();
    const entries = Object.entries(map).slice(-19);
    entries.push([quoteId, key]);
    storage()?.setItem(IDEM_KEY, JSON.stringify(Object.fromEntries(entries)));
    return key;
  } catch {
    return crypto.randomUUID();
  }
}

// File kalender .ics memakai waktu server (RFC3339), bukan hitungan klien.
export function calendarFile(reservation: Reservation, address: string) {
  const customerName = reservation.customer?.name?.trim() || "";
  const utc = (iso: string) =>
    new Date(iso)
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}/, "");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Tentang Kopi by TREN//Reservasi//ID",
    "BEGIN:VEVENT",
    `UID:${reservation.code}@tentangkopi`,
    `DTSTAMP:${utc(reservation.serverTime)}`,
    `DTSTART:${utc(reservation.startAt)}`,
    `DTEND:${utc(reservation.endAt)}`,
    `SUMMARY:Meeting Area · Tentang Kopi by TREN`,
    customerName
      ? `Reservasi atas nama ${customerName} — Kode reservasi ${reservation.code}`
      : `Kode reservasi ${reservation.code}`,
    `LOCATION:${address.replace(/,/g, "\\,")}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}
