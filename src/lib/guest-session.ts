import { apiFetch, ApiError } from "./api";
import type { GuestSessionResponse } from "./api-types";

// Sesi tamu dipakai reservasi dan pesanan meja. Cookie-nya HttpOnly dan
// same-origin (/v1 diproxy oleh Next ke Go); yang disimpan di sini hanya token
// CSRF selama halaman terbuka.

let csrfToken: string | null = null;
let pending: Promise<string> | null = null;

// Permintaan bersamaan digabung: dua POST tanpa cookie akan membuat dua sesi,
// dan pesanan milik sesi pertama menjadi tidak terlihat.
export function ensureSession(force = false): Promise<string> {
  if (csrfToken && !force) return Promise.resolve(csrfToken);
  pending ??= apiFetch<GuestSessionResponse>("/v1/guest-session", {
    method: "POST",
  })
    .then((session) => {
      csrfToken = session.csrfToken;
      return session.csrfToken;
    })
    .finally(() => {
      pending = null;
    });
  return pending;
}

// withSession mengulang sekali setelah sesi kedaluwarsa (401) atau token CSRF
// diputar tab lain. Ini bukan retry buta: pada kedua kasus itu server menolak
// sebelum memproses permintaan.
export async function withSession<T>(
  run: (csrf: string) => Promise<T>,
): Promise<T> {
  try {
    return await run(await ensureSession());
  } catch (error) {
    if (
      error instanceof ApiError &&
      (error.status === 401 || error.code === "csrf_failed")
    ) {
      return run(await ensureSession(true));
    }
    throw error;
  }
}
