import type { ErrorEnvelope } from "./api-types";

// ApiError membawa kode stabil dari backend supaya UI bisa memetakan pesan
// tanpa membaca teks bebas.
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields?: { field: string; message: string }[];
  readonly requestId?: string;

  constructor(
    status: number,
    code: string,
    message: string,
    fields?: { field: string; message: string }[],
    requestId?: string,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fields = fields;
    this.requestId = requestId;
  }

  fieldErrors(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const f of this.fields ?? []) out[f.field] = f.message;
    return out;
  }
}

type FetchOptions = Omit<RequestInit, "body"> & {
  body?: unknown;
  csrf?: string;
  idempotencyKey?: string;
};

// apiFetch memakai cookie sesi (same-origin) dan tidak pernah mem-cache state
// operasional. Semua error dinormalisasi menjadi ApiError.
export async function apiFetch<T>(
  path: string,
  options: FetchOptions = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body !== undefined)
    headers.set("Content-Type", "application/json");
  if (options.csrf) headers.set("X-CSRF-Token", options.csrf);
  if (options.idempotencyKey)
    headers.set("Idempotency-Key", options.idempotencyKey);

  const response = await fetch(path, {
    ...options,
    headers,
    credentials: "same-origin",
    cache: "no-store",
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const envelope = parsed as ErrorEnvelope | null;
    const body = envelope?.error;
    throw new ApiError(
      response.status,
      body?.code ?? "unknown_error",
      body?.message ?? "Terjadi kesalahan. Coba lagi.",
      body?.fields,
      envelope?.requestId,
    );
  }
  return parsed as T;
}
