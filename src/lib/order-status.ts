// Status pesanan meja untuk tampilan pelanggan. Murni (hanya impor tipe).
//
// QRIS yang dipakai adalah QRIS statis kafe: pelanggan mengetik nominal
// sendiri, menekan "Saya sudah bayar", lalu kasir mencocokkan uangnya di
// aplikasi merchant. Sistem tidak pernah tahu sendiri bahwa uangnya masuk.
import type { TableOrder, TableOrderLine, TableOrderStatus } from "./api-types";

const ENDED: ReadonlySet<TableOrderStatus> = new Set<TableOrderStatus>([
  "completed",
  "cancelled",
  "expired",
]);

const idr = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

type PaymentView = Pick<TableOrder, "status" | "payment">;

/** Pesanan yang statusnya masih bisa berubah dan perlu dipantau. */
export const isActive = (order: Pick<TableOrder, "status">) =>
  !ENDED.has(order.status);

/**
 * QRIS yang masih perlu dibayar: belum diklaim, atau kasir belum menemukan
 * uang dari klaim terakhir.
 */
export const needsPayment = (order: Pick<TableOrder, "status">) =>
  order.status === "awaiting_payment";

/** Pelanggan sudah menekan "Saya sudah bayar" dan kasir sedang mencocokkan. */
export const isChecking = (order: Pick<TableOrder, "status">) =>
  order.status === "payment_review";

/** QRIS yang pernah diklaim: uangnya mungkin sudah masuk. */
export const wasClaimed = (order: Pick<TableOrder, "payment">) =>
  Boolean(order.payment?.claimedAt);

/** Kasir tidak menemukan uang dari klaim terakhir. */
export const paymentMissing = (order: PaymentView) =>
  order.status === "awaiting_payment" && order.payment?.state === "missing";

/**
 * Pelanggan boleh membatalkan sendiri selama belum pernah membayar. Setelah
 * "Saya sudah bayar", uangnya mungkin sudah masuk, jadi pembatalan lewat kasir.
 */
export const canCancel = (order: PaymentView) =>
  order.status === "awaiting_cashier" ||
  (order.status === "awaiting_payment" && !wasClaimed(order));

export function statusLabel(status: TableOrderStatus): string {
  switch (status) {
    case "awaiting_payment":
      return "Menunggu pembayaran";
    case "awaiting_cashier":
      return "Bayar di kasir";
    case "payment_review":
      return "Dicek kasir";
    case "queued":
      return "Masuk antrean";
    case "preparing":
      return "Sedang dibuat";
    case "delivering":
      return "Sedang diantar";
    case "completed":
      return "Sudah di meja";
    case "cancelled":
      return "Dibatalkan";
    case "expired":
      return "Kedaluwarsa";
  }
}

/** Label singkat satu pesanan, termasuk QRIS yang belum ditemukan kasir. */
export const orderLabel = (order: PaymentView) =>
  paymentMissing(order)
    ? "Pembayaran belum ditemukan"
    : statusLabel(order.status);

/**
 * Nama baris pesanan untuk dibaca orang. Sajian dipisah dari nama: di katalog
 * Cafe Latte dingin dan hangat bernama sama, sedangkan sebagian lain diawali
 * "Ice"/"Hot".
 */
export function lineName(line: Pick<TableOrderLine, "name" | "serving">): {
  name: string;
  serving: string | null;
} {
  return {
    name: line.name.replace(/^(Hot|Ice)\s+/, ""),
    serving:
      line.serving === "hot"
        ? "Hangat"
        : line.serving === "iced"
          ? "Dingin"
          : null,
  };
}

/** Kalimat besar di halaman status. */
export function statusHeadline(order: TableOrder): string {
  switch (order.status) {
    case "awaiting_payment":
      return paymentMissing(order)
        ? "Kasir belum menemukan pembayaranmu."
        : "Selesaikan pembayaran QRIS dulu, ya.";
    case "awaiting_cashier":
      return "Bayar di kasir dulu, ya.";
    case "payment_review":
      return "Pembayaranmu sedang dicek kasir.";
    case "queued":
      return "Pesananmu sudah masuk.";
    case "preparing":
      return "Pesananmu sedang dibuat.";
    case "delivering":
      return "Pesananmu sedang diantar ke mejamu.";
    case "completed":
      return "Selamat menikmati.";
    case "cancelled":
      return "Pesanan ini dibatalkan.";
    case "expired":
      return "Waktu pembayaran habis.";
  }
}

export type StepState = "done" | "now" | "todo";

export type TimelineStep = {
  id: "paid" | "preparing" | "delivering" | "completed";
  title: string;
  detail: string;
  state: StepState;
  at?: string;
};

/** Langkah pertama: pembayaran, sesuai cara bayar dan keadaan QRIS-nya. */
function paymentStep(order: TableOrder, paid: boolean) {
  const amount = idr.format(order.total);
  if (paid)
    return {
      title: "Pesanan diterima",
      detail:
        order.paymentMethod === "cashier"
          ? "Lunas di kasir."
          : "Lunas lewat QRIS, sudah dicek kasir.",
    };
  if (order.paymentMethod === "cashier")
    return {
      title: "Bayar di kasir",
      detail: `Tunjukkan nomor ${order.displayNo} ke kasir.`,
    };
  if (order.status === "payment_review")
    return {
      title: "Dicek kasir",
      detail: `Kasir mencocokkan ${amount} dengan uang yang masuk.`,
    };
  if (paymentMissing(order))
    return {
      title: "Pembayaran belum ditemukan",
      detail: "Bayar lagi lewat QRIS, atau minta kasir mengecek ulang.",
    };
  return {
    title: "Bayar dengan QRIS",
    detail: `Ketik ${amount} saat membayar.`,
  };
}

/** Empat langkah pesanan; kosong untuk pesanan yang sudah berakhir batal. */
export function timeline(order: TableOrder): TimelineStep[] {
  const current = (
    {
      awaiting_payment: 0,
      awaiting_cashier: 0,
      payment_review: 0,
      queued: 1,
      preparing: 1,
      delivering: 2,
      completed: 4,
    } as Partial<Record<TableOrderStatus, number>>
  )[order.status];
  if (current === undefined) return [];

  const steps: Omit<TimelineStep, "state">[] = [
    {
      id: "paid",
      ...paymentStep(order, current > 0),
      at: order.timeline.paidAt,
    },
    {
      id: "preparing",
      title: "Dibuat",
      detail:
        order.status === "queued"
          ? "Masuk antrean, sebentar lagi dibuat."
          : "Barista dan dapur menyiapkan pesananmu.",
      at: order.timeline.preparingAt,
    },
    {
      id: "delivering",
      title: `Diantar ke ${order.table.label}`,
      detail: "Tetap di meja, kami yang datang.",
      at: order.timeline.deliveringAt,
    },
    {
      id: "completed",
      title: "Selesai",
      detail: "Selamat menikmati.",
      at: order.timeline.completedAt,
    },
  ];
  return steps.map((step, index) => ({
    ...step,
    state: index < current ? "done" : index === current ? "now" : "todo",
  }));
}

/** Pesanan yang paling perlu dilihat pelanggan: terbaru yang belum berakhir. */
export function latestActive(orders: TableOrder[]): TableOrder | undefined {
  return orders
    .filter(isActive)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
}
