// Status pesanan meja untuk tampilan pelanggan. Murni (hanya impor tipe).
//
// Pesanan QRIS baru memakai DOKU Checkout: pelanggan membuka halaman pembayaran
// dari checkoutUrl dan statusnya dikonfirmasi webhook/rekonsiliasi. Pesanan
// lama tetap memakai QRIS statis (provider "static"): pelanggan mengetik nominal
// sendiri, menekan "Saya sudah bayar", lalu kasir mencocokkan uangnya.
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
type PaymentOnly = Pick<TableOrder, "payment">;

/** Keadaan pembayaran QRIS DOKU Checkout. */
export type DokuPaymentPhase =
  | "preparing"
  | "pending"
  | "unknown"
  | "failed"
  | "expired"
  | "closed"
  | "paid";

/**
 * Provider QRIS. Pesanan lama tanpa field provider dianggap QRIS statis;
 * backend baru selalu mengisi "doku" atau "static".
 */
export function isDokuPayment(order: PaymentOnly): boolean {
  return order.payment?.provider === "doku";
}

/**
 * Keadaan pembayaran DOKU untuk tampilan; null untuk pesanan kasir atau QRIS
 * statis. Nilai state yang tidak dikenal diperlakukan sebagai "unknown" agar
 * UI tetap menampilkan tombol periksa status, bukan menganggapnya lunas.
 */
export function dokuPhase(order: PaymentOnly): DokuPaymentPhase | null {
  if (!isDokuPayment(order)) return null;
  switch (order.payment?.state) {
    case "preparing":
    case "pending":
    case "unknown":
    case "failed":
    case "expired":
    case "closed":
    case "paid":
      return order.payment.state;
    default:
      return "unknown";
  }
}

/** URL halaman pembayaran DOKU; kosong untuk QRIS statis atau mode mock. */
export const paymentCheckoutUrl = (order: PaymentOnly): string | undefined =>
  isDokuPayment(order) ? order.payment?.checkoutUrl : undefined;

/** Pesanan yang statusnya masih bisa berubah dan perlu dipantau. */
export const isActive = (order: Pick<TableOrder, "status">) =>
  !ENDED.has(order.status);

/**
 * QRIS yang masih perlu dibayar: belum diklaim, atau kasir belum menemukan
 * uang dari klaim terakhir. Untuk DOKU, pesanan tetap di awaiting_payment
 * selama halaman pembayaran disiapkan, menunggu, gagal, atau belum dipastikan.
 */
export const needsPayment = (order: Pick<TableOrder, "status">) =>
  order.status === "awaiting_payment";

/**
 * Pembayaran sedang ditinjau staf: QRIS statis yang diklaim pelanggan, atau
 * pembayaran QRIS DOKU yang masuk terlambat/tidak cocok.
 */
export const isChecking = (order: Pick<TableOrder, "status">) =>
  order.status === "payment_review";

/**
 * QRIS statis yang pernah diklaim: uangnya mungkin sudah masuk. Untuk DOKU,
 * backend juga mengisi claimedAt saat membuka telaah staf, tetapi keputusan
 * tetap mengikuti status dan provider.
 */
export const wasClaimed = (order: PaymentOnly) =>
  Boolean(order.payment?.claimedAt);

/** Kasir tidak menemukan uang dari klaim QRIS statis terakhir. */
export const paymentMissing = (order: PaymentView) =>
  order.status === "awaiting_payment" &&
  !isDokuPayment(order) &&
  order.payment?.state === "missing";

/**
 * Pelanggan boleh membatalkan sendiri selama belum pernah membayar. QRIS
 * statis yang sudah diklaim hanya bisa dibatalkan kasir; QRIS DOKU boleh
 * dibatalkan selama belum tercatat lunas (pembayaran terlambat masuk jalur
 * review staf).
 */
export const canCancel = (order: PaymentView) =>
  order.status === "awaiting_cashier" ||
  (order.status === "awaiting_payment" &&
    (isDokuPayment(order)
      ? order.payment?.state !== "paid"
      : !wasClaimed(order)));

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

/**
 * Label singkat satu pesanan, termasuk keadaan pembayaran yang perlu perhatian
 * (QRIS statis belum ditemukan, atau halaman pembayaran DOKU gagal/kedaluwarsa).
 */
export const orderLabel = (order: PaymentView) => {
  if (paymentMissing(order)) return "Pembayaran belum ditemukan";
  if (order.status === "awaiting_payment") {
    switch (dokuPhase(order)) {
      case "failed":
        return "Pembayaran QRIS gagal";
      case "expired":
        return "Waktu pembayaran habis";
      case "closed":
        return "Pembayaran ditutup";
      case "unknown":
        return "Status pembayaran belum pasti";
      case "preparing":
        return "Menyiapkan pembayaran";
      case "paid":
        return "Pembayaran diterima";
    }
  }
  return statusLabel(order.status);
};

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
      if (paymentMissing(order)) return "Kasir belum menemukan pembayaranmu.";
      switch (dokuPhase(order)) {
        case "failed":
          return "Pembayaran QRIS belum berhasil.";
        case "expired":
          return "Waktu pembayaran QRIS habis.";
        case "closed":
          return "Pembayaran QRIS ditutup.";
        case "unknown":
          return "Status pembayaranmu sedang dipastikan.";
        case "paid":
          return "Pembayaran QRIS sedang dikonfirmasi.";
        default:
          return "Selesaikan pembayaran QRIS dulu, ya.";
      }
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

/**
 * Langkah pertama: pembayaran, sesuai provider dan keadaan pembayarannya.
 * QRIS statis legacy memakai instruksi nominal; QRIS DOKU mengarah ke halaman
 * pembayaran DOKU tanpa instruksi mengetik nominal.
 */
function paymentStep(order: TableOrder, paid: boolean) {
  const amount = idr.format(order.total);
  if (paid)
    return {
      title: "Pesanan diterima",
      detail:
        order.paymentMethod === "cashier"
          ? "Lunas di kasir."
          : isDokuPayment(order)
            ? "Lunas lewat QRIS DOKU."
            : "Lunas lewat QRIS, sudah dicek kasir.",
    };
  if (order.paymentMethod === "cashier")
    return {
      title: "Bayar di kasir",
      detail: `Tunjukkan nomor ${order.displayNo} ke kasir.`,
    };
  if (isDokuPayment(order)) {
    if (order.status === "payment_review")
      return {
        title: "Dicek kasir",
        detail: `Kasir memeriksa pembayaran ${amount} yang masuk.`,
      };
    switch (dokuPhase(order)) {
      case "preparing":
        return {
          title: "Menyiapkan pembayaran QRIS",
          detail: "Halaman pembayaran QRIS DOKU sedang disiapkan.",
        };
      case "unknown":
        return {
          title: "Status pembayaran belum pasti",
          detail: "Kami sedang memeriksa pembayaranmu. Jangan bayar ulang.",
        };
      case "failed":
        return {
          title: "Pembayaran QRIS gagal",
          detail: "Coba periksa status atau ganti ke bayar di kasir.",
        };
      case "expired":
        return {
          title: "Waktu pembayaran habis",
          detail: "Pesanan tidak dikirim ke barista.",
        };
      case "closed":
        return {
          title: "Pembayaran ditutup",
          detail: "Pesanan tidak dikirim ke barista.",
        };
      case "paid":
        return {
          title: "Pembayaran diterima",
          detail: "Pesananmu segera masuk ke barista.",
        };
      default:
        return {
          title: "Bayar dengan QRIS",
          detail: `Selesaikan pembayaran ${amount} di halaman pembayaran QRIS DOKU.`,
        };
    }
  }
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
