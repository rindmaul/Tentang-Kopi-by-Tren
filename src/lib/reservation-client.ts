import { apiFetch, ApiError } from "./api";
import type {
  AvailabilityResponse,
  GuestSessionResponse,
  MenuResponse,
  PackageSnapshot,
  QuoteRequest,
  QuoteResponse,
  Reservation,
  ReservationConfig,
} from "./api-types";
import type { Counts, Draft } from "./reservation-draft";

// Semua panggilan memakai origin yang sama (/v1 diproxy oleh Next ke Go),
// sehingga cookie sesi HttpOnly tetap same-origin.

let csrfToken: string | null = null;

export async function ensureSession(force = false): Promise<string> {
  if (csrfToken && !force) return csrfToken;
  const session = await apiFetch<GuestSessionResponse>("/v1/guest-session", {
    method: "POST",
  });
  csrfToken = session.csrfToken;
  return csrfToken;
}

// withSession mengulang sekali setelah sesi kedaluwarsa (401), memakai sesi
// baru. Ini bukan retry buta untuk error lain.
export async function withSession<T>(
  run: (csrf: string) => Promise<T>,
): Promise<T> {
  try {
    return await run(await ensureSession());
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      return run(await ensureSession(true));
    }
    throw error;
  }
}

export const loadConfig = () =>
  apiFetch<ReservationConfig>("/v1/reservation-config");
export const loadMenu = () => apiFetch<MenuResponse>("/v1/menu");

export function loadAvailability(date: string, packageId?: string) {
  const query = new URLSearchParams({ date });
  if (packageId) query.set("packageId", packageId);
  return apiFetch<AvailabilityResponse>(`/v1/availability?${query}`);
}

// selectedPackage memilih paket dari URL; paket default dipakai bila kosong
// atau tidak dikenal supaya form tetap bisa dibuka.
export function selectedPackage(
  config: ReservationConfig,
  packageId?: string,
): PackageSnapshot {
  const packages = config.packages ?? [];
  if (packageId === "fnb") {
    const fnb = packages.find((pkg) => pkg.minSpend > 0);
    if (fnb) return fnb;
  }
  if (packageId) {
    const exact = packages.find((pkg) => pkg.id === packageId);
    if (exact) return exact;
  }
  return config.package;
}

export function createQuote(request: QuoteRequest, csrf: string) {
  return apiFetch<QuoteResponse>("/v1/reservation-quotes", {
    method: "POST",
    body: request,
    csrf,
  });
}

export function createReservation(
  quoteId: string,
  csrf: string,
  idempotencyKey: string,
) {
  return apiFetch<Reservation>("/v1/reservations", {
    method: "POST",
    body: { quoteId },
    csrf,
    idempotencyKey,
  });
}

export function getReservation(id: string) {
  return apiFetch<Reservation>(`/v1/reservations/${id}`);
}

export function requestPaymentRefresh(id: string, csrf: string) {
  return apiFetch<{ status: string }>(
    `/v1/reservations/${id}/payment-refresh`,
    { method: "POST", csrf },
  );
}

// --- katalog untuk form ---

export type CatalogItem = {
  id: string;
  name: string;
  price: number;
  categoryId: string;
  categoryLabel: string;
  note?: string;
};

export type CatalogGroup = {
  id: string;
  label: string;
  items: CatalogItem[];
};

export type Catalog = {
  items: Map<string, CatalogItem>;
  groups: Map<string, CatalogGroup>;
};

export function buildCatalog(menu: MenuResponse): Catalog {
  const items = new Map<string, CatalogItem>();
  const groups = new Map<string, CatalogGroup>();
  for (const category of menu.categories) {
    const group: CatalogGroup = {
      id: category.id,
      label: category.label,
      items: [],
    };
    for (const item of category.items) {
      const entry: CatalogItem = {
        id: item.id,
        name: item.name,
        price: item.price,
        categoryId: category.id,
        categoryLabel: category.label,
      };
      items.set(item.id, entry);
      group.items.push(entry);
    }
    groups.set(category.id, group);
  }
  return { items, groups };
}

// PLATTER_ITEM adalah baris paket, bukan menu yang bisa dibeli terpisah.
export const PLATTER_ITEM: CatalogItem = {
  id: "platter",
  name: "Platter",
  price: 0,
  categoryId: "platter",
  categoryLabel: "Termasuk paket",
  note: "Satu piring berisi 4 camilan",
};

// configuredGroups memetakan grup pilihan dari server ke item katalog.
export function configuredGroups(
  config: ReservationConfig,
  catalog: Catalog,
  kind: "drink" | "extra",
): CatalogGroup[] {
  const source = kind === "drink" ? config.drinkGroups : config.extraGroups;
  const out: CatalogGroup[] = [];
  for (const group of source) {
    const items = group.itemIds
      .map((id) => catalog.items.get(id))
      .filter((item): item is CatalogItem => Boolean(item));
    if (items.length > 0) out.push({ id: group.id, label: group.label, items });
  }
  return out;
}

// --- permintaan quote dari draft ---

const selections = (counts: Counts) =>
  Object.entries(counts)
    .filter(([, quantity]) => quantity > 0)
    .map(([itemId, quantity]) => ({ itemId, quantity }));

export function buildQuoteInput(
  draft: Draft,
  config: ReservationConfig,
  packageId?: string,
): QuoteRequest {
  const pkg = selectedPackage(config, packageId);
  const foodPackage = pkg.minSpend > 0;
  const request: QuoteRequest = {
    packageId: pkg.id,
    date: draft.date,
    startHour: draft.start ?? 0,
    // Ruang tidak dipilih tamu; backend memakai area indoor.
    roomPreference: draft.room || "indoor",
    guestCount: draft.guests,
    tableLayout: draft.layout,
    purpose: draft.purpose,
    customer: {
      name: draft.name.trim(),
      email: draft.email.trim(),
      phone: draft.phone.trim(),
    },
    // Paket F&B tidak memakai platter/minuman paket; seluruh menu masuk extras.
    platterQuantity: foodPackage ? 0 : draft.platters,
    drinks: foodPackage ? [] : selections(draft.drinks),
    extras: selections(draft.extras),
  };
  if (draft.org.trim()) request.customer.organization = draft.org.trim();
  if (draft.notes.trim()) request.notes = draft.notes.trim();
  return request;
}

// extrasSubtotal hanya untuk pratinjau di browser. Total otoritatif tetap
// dihitung server lewat quote.
export function extrasSubtotal(draft: Draft, catalog: Catalog): number {
  let sum = 0;
  for (const [id, qty] of Object.entries(draft.extras)) {
    const item = catalog.items.get(id);
    if (item) sum += item.price * qty;
  }
  return sum;
}

// --- status pembayaran untuk UI ---

export type PaymentPhase =
  | "queued"
  | "preparing"
  | "pending"
  | "unknown"
  | "paid"
  | "failed"
  | "expired"
  | "review";

export function paymentPhase(reservation: Reservation): PaymentPhase {
  switch (reservation.status) {
    case "confirmed":
      return "paid";
    case "payment_review":
      return "review";
    case "payment_failed":
      return "failed";
    case "expired":
      return "expired";
    case "cancelled":
      return "failed";
    default:
      break;
  }
  switch (reservation.payment.status) {
    case "queued":
    case "creating":
      return "preparing";
    case "pending":
      return "pending";
    case "unknown":
      return "unknown";
    case "paid":
      return "paid";
    case "failed":
      return "failed";
    case "expired":
      return "expired";
    default:
      return "preparing";
  }
}

export function paymentCopy(phase: PaymentPhase): {
  title: string;
  message: string;
} {
  switch (phase) {
    case "queued":
    case "preparing":
      return {
        title: "Menyiapkan QRIS",
        message:
          "Kode pembayaran sedang dibuat. Halaman ini akan diperbarui otomatis.",
      };
    case "pending":
      return {
        title: "Menunggu pembayaran",
        message:
          "Pindai QRIS dengan aplikasi bank atau e-wallet, lalu tunggu konfirmasi.",
      };
    case "unknown":
      return {
        title: "Status pembayaran belum pasti",
        message:
          "Kami sedang memeriksa ke penyedia pembayaran. Jangan membayar ulang.",
      };
    case "review":
      return {
        title: "Pembayaran perlu ditinjau",
        message: "Tim kami akan memeriksa pembayaran ini dan menghubungi Anda.",
      };
    case "failed":
      return {
        title: "Pembayaran gagal",
        message:
          "Slot ini dilepas. Silakan buat reservasi baru jika masih ingin memesan.",
      };
    case "expired":
      return {
        title: "Waktu pembayaran habis",
        message: "Reservasi kedaluwarsa dan tidak menahan slot lagi.",
      };
    case "paid":
      return {
        title: "Pembayaran diterima",
        message: "Reservasi Anda sudah dikonfirmasi.",
      };
  }
}

export const formatIDR = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
