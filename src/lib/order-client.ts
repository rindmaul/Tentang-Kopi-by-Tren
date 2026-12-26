import { apiFetch, ApiError } from "./api";
import type {
  CreateTableOrderRequest,
  MenuResponse,
  PaymentRefreshResponse,
  Site,
  TableInfo,
  TableOrder,
  TableOrderListResponse,
} from "./api-types";
import { withSession } from "./guest-session";

// Semua panggilan memakai origin yang sama (/v1 diproxy ke Go). Pesanan
// terikat ke sesi tamu, jadi membaca pun lewat withSession.

export const loadTable = (token: string) =>
  apiFetch<TableInfo>(`/v1/tables/${encodeURIComponent(token)}`);

export const loadMenu = () => apiFetch<MenuResponse>("/v1/menu");

export const loadSite = () => apiFetch<Site>("/v1/site");

export const listOrders = (token: string) =>
  withSession(() =>
    apiFetch<TableOrderListResponse>(
      `/v1/table-orders?tableToken=${encodeURIComponent(token)}`,
    ),
  );

export const createOrder = (
  request: CreateTableOrderRequest,
  idempotencyKey: string,
) =>
  withSession((csrf) =>
    apiFetch<TableOrder>("/v1/table-orders", {
      method: "POST",
      body: request,
      csrf,
      idempotencyKey,
    }),
  );

export const cancelOrder = (id: string) =>
  withSession((csrf) =>
    apiFetch<TableOrder>(`/v1/table-orders/${encodeURIComponent(id)}/cancel`, {
      method: "POST",
      csrf,
    }),
  );

/** Pelanggan menekan "Saya sudah bayar". Hanya untuk QRIS statis legacy. */
export const claimPayment = (id: string) =>
  withSession((csrf) =>
    apiFetch<TableOrder>(
      `/v1/table-orders/${encodeURIComponent(id)}/payment-claim`,
      {
        method: "POST",
        csrf,
      },
    ),
  );

/**
 * Meminta rekonsiliasi status pembayaran QRIS DOKU. Hanya mengantrekan job;
 * status terbaru tetap dibaca lewat listOrders. Hanya untuk provider "doku".
 */
export const refreshTableOrderPayment = (id: string) =>
  withSession((csrf) =>
    apiFetch<PaymentRefreshResponse>(
      `/v1/table-orders/${encodeURIComponent(id)}/payment-refresh`,
      {
        method: "POST",
        csrf,
      },
    ),
  );

/** UUID v4; randomUUID tidak ada di HTTP non-localhost (uji lewat LAN). */
export function newIdempotencyKey(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0"));
  return [
    hex.slice(0, 4),
    hex.slice(4, 6),
    hex.slice(6, 8),
    hex.slice(8, 10),
    hex.slice(10),
  ]
    .map((part) => part.join(""))
    .join("-");
}

export function orderErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError))
    return "Koneksi bermasalah. Periksa internetmu lalu coba lagi.";
  switch (error.code) {
    case "store_closed":
      return "Kedai sedang tutup, jadi pesanan belum bisa dikirim.";
    case "price_changed":
      return "Harga menu baru saja berubah. Cek totalnya lalu kirim lagi.";
    case "rate_limited":
      return "Terlalu banyak pesanan dari meja ini. Tunggu sebentar atau panggil staf kami.";
    case "ordering_disabled":
      return "Pemesanan dari meja sedang dinonaktifkan. Silakan pesan di kasir.";
    case "payment_disabled":
      return "QRIS belum tersedia. Pilih bayar di kasir.";
    case "pending_payment_exists":
      return "Masih ada pesanan QRIS yang belum selesai dibayar.";
    case "table_not_found":
      return "QR meja ini sudah tidak berlaku. Panggil staf kami, ya.";
    case "not_found":
      return "Pesanan ini sudah tidak tersedia di sesi ini.";
    case "validation_failed":
      return "Ada isian yang perlu diperbaiki.";
    case "invalid_state":
      return "Status pesanan sudah berubah, jadi aksi ini tidak bisa dilakukan.";
    case "database_unavailable":
    case "request_timeout":
      return "Pemesanan sedang tidak tersedia. Coba lagi sebentar.";
    default:
      return error.message;
  }
}
