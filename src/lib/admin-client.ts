import { apiFetch, ApiError } from "./api";
import type {
  AdminDiningTable,
  AdminDiningTableListResponse,
  AdminReservationDetail,
  AdminReservationListResponse,
  AdminSession,
  AdminTableOrder,
  AdminTableOrderListResponse,
  Block,
  BlockListResponse,
  EmailFailureListResponse,
  PaymentReviewListResponse,
  Refund,
} from "./api-types";

// Token CSRF staf disimpan di sessionStorage: hanya untuk tab ini dan hilang
// saat tab ditutup. Cookie sesi tetap HttpOnly dan tidak bisa dibaca JS.
const CSRF_KEY = "tentang-kopi:admin-csrf";

function readCSRF(): string {
  try {
    return sessionStorage.getItem(CSRF_KEY) ?? "";
  } catch {
    return "";
  }
}

function writeCSRF(token: string) {
  try {
    sessionStorage.setItem(CSRF_KEY, token);
  } catch {}
}

export function clearAdminState() {
  try {
    sessionStorage.removeItem(CSRF_KEY);
  } catch {}
}

export async function adminLogin(
  email: string,
  password: string,
): Promise<AdminSession> {
  const session = await apiFetch<AdminSession>("/v1/admin/login", {
    method: "POST",
    body: { email, password },
  });
  writeCSRF(session.csrfToken);
  return session;
}

export async function adminSession(): Promise<AdminSession> {
  const session = await apiFetch<AdminSession>("/v1/admin/session");
  writeCSRF(session.csrfToken);
  return session;
}

export async function adminLogout(): Promise<void> {
  await apiFetch<void>("/v1/admin/logout", {
    method: "POST",
    csrf: readCSRF(),
  });
  clearAdminState();
}

// Membuka halaman staf di tab lain memutar token CSRF sesi yang sama. Token
// basi ditolak sebelum aksi diproses, jadi aman diulang sekali dengan token
// baru; layar kasir sering terbuka bersamaan dengan halaman staf lain.
async function withCSRF<T>(run: (csrf: string) => Promise<T>): Promise<T> {
  try {
    return await run(readCSRF());
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== "csrf_failed")
      throw error;
    return run((await adminSession()).csrfToken);
  }
}

function mutation<T>(
  path: string,
  body?: unknown,
  method: "POST" | "PATCH" = "POST",
): Promise<T> {
  return withCSRF((csrf) => apiFetch<T>(path, { method, body, csrf }));
}

export function listReservations(params: {
  date?: string;
  status?: string;
  cursor?: string;
  limit?: number;
}): Promise<AdminReservationListResponse> {
  const query = new URLSearchParams();
  if (params.date) query.set("date", params.date);
  if (params.status) query.set("status", params.status);
  if (params.cursor) query.set("cursor", params.cursor);
  if (params.limit) query.set("limit", String(params.limit));
  const suffix = query.toString();
  return apiFetch<AdminReservationListResponse>(
    "/v1/admin/reservations" + (suffix ? "?" + suffix : ""),
  );
}

export const getReservationDetail = (id: string) =>
  apiFetch<AdminReservationDetail>(`/v1/admin/reservations/${id}`);

export const cancelReservation = (
  id: string,
  reason: string,
  version: number,
) =>
  mutation<AdminReservationDetail>(`/v1/admin/reservations/${id}/cancel`, {
    reason,
    version,
  });

export const confirmReservation = (
  id: string,
  reason: string,
  version: number,
) =>
  mutation<AdminReservationDetail>(`/v1/admin/reservations/${id}/confirm`, {
    reason,
    version,
  });

export const reconcileReservation = (id: string) =>
  mutation<{ status: string }>(`/v1/admin/reservations/${id}/reconcile`);

export const listBlocks = (from?: string, to?: string) => {
  const query = new URLSearchParams();
  if (from) query.set("from", from);
  if (to) query.set("to", to);
  const suffix = query.toString();
  return apiFetch<BlockListResponse>(
    "/v1/admin/blocks" + (suffix ? "?" + suffix : ""),
  );
};

export const createBlock = (startAt: string, endAt: string, reason: string) =>
  mutation<Block>("/v1/admin/blocks", { startAt, endAt, reason });

export async function deleteBlock(id: string): Promise<void> {
  await apiFetch<void>(`/v1/admin/blocks/${id}`, {
    method: "DELETE",
    csrf: readCSRF(),
  });
}

export const listReviews = () =>
  apiFetch<PaymentReviewListResponse>("/v1/admin/payment-reviews");

export const listEmailFailures = () =>
  apiFetch<EmailFailureListResponse>("/v1/admin/email-failures");

export const retryNotification = (id: string) =>
  mutation<{ status: string }>(`/v1/admin/notifications/${id}/retry`);

export const recordRefund = (
  paymentId: string,
  amount: number,
  externalReference: string,
  reason: string,
) =>
  mutation<Refund>(`/v1/admin/payments/${paymentId}/refunds`, {
    amount,
    externalReference,
    reason,
  });

// --- pesanan meja ---

export function listTableOrders(
  scope: "active" | "history",
  date?: string,
): Promise<AdminTableOrderListResponse> {
  const query = new URLSearchParams({ scope });
  if (date) query.set("date", date);
  return apiFetch<AdminTableOrderListResponse>(
    "/v1/admin/table-orders?" + query.toString(),
  );
}

export const confirmTableOrderPayment = (id: string, version: number) =>
  mutation<AdminTableOrder>(`/v1/admin/table-orders/${id}/confirm-payment`, {
    version,
  });

/** Kasir tidak menemukan uang QRIS yang diklaim pelanggan. */
export const markTableOrderPaymentMissing = (id: string, version: number) =>
  mutation<AdminTableOrder>(`/v1/admin/table-orders/${id}/payment-missing`, {
    version,
  });

export const setTableOrderStatus = (
  id: string,
  status: "queued" | "preparing" | "delivering" | "completed",
  version: number,
) =>
  mutation<AdminTableOrder>(`/v1/admin/table-orders/${id}/status`, {
    status,
    version,
  });

export const cancelTableOrder = (id: string, reason: string, version: number) =>
  mutation<AdminTableOrder>(`/v1/admin/table-orders/${id}/cancel`, {
    reason,
    version,
  });

export const refundTableOrder = (
  id: string,
  reference: string,
  version: number,
) =>
  mutation<AdminTableOrder>(`/v1/admin/table-orders/${id}/refund`, {
    reference,
    version,
  });

// --- meja ---

export const listDiningTables = () =>
  apiFetch<AdminDiningTableListResponse>("/v1/admin/tables");

export const createDiningTables = (from: number, to: number, area: string) =>
  mutation<AdminDiningTableListResponse>("/v1/admin/tables", {
    from,
    to,
    ...(area ? { area } : {}),
  });

export const updateDiningTable = (
  id: string,
  change: { area?: string; active?: boolean },
) => mutation<AdminDiningTable>(`/v1/admin/tables/${id}`, change, "PATCH");

export const rotateDiningTableToken = (id: string) =>
  mutation<AdminDiningTable>(`/v1/admin/tables/${id}/rotate-token`);

export function adminErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === "table_number_taken")
      return "Semua nomor meja pada rentang itu sudah ada.";
    if (error.code === "invalid_state")
      return "Status data sudah berubah, jadi aksi ini tidak bisa dilakukan.";
    if (error.code === "stale_version")
      return "Data sudah berubah. Muat ulang halaman lalu ulangi.";
    if (error.code === "slot_unavailable")
      return "Slot bentrok dengan reservasi atau blokir lain.";
    if (error.code === "payment_not_verified")
      return "Pembayaran belum punya bukti sukses terverifikasi.";
    return error.message;
  }
  return "Terjadi kesalahan. Coba lagi.";
}

export const isUnauthorized = (error: unknown) =>
  error instanceof ApiError && error.status === 401;
