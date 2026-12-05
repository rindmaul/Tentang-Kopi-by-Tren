import { apiFetch, ApiError } from "./api";
import type {
  AdminReservationDetail,
  AdminReservationListResponse,
  AdminSession,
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

function mutation<T>(path: string, body?: unknown): Promise<T> {
  return apiFetch<T>(path, { method: "POST", body, csrf: readCSRF() });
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

export function adminErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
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
