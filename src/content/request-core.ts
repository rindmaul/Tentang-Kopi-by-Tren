export type BackendResult =
  | { ok: true; value: unknown }
  | { ok: false; reason: "network" | "http" | "invalid-json" };

export type BackendFetch = (
  input: string,
  init: RequestInit,
) => Promise<Response>;

// Konten publik dibaca pada tiap request, bukan dibekukan saat `next build`.
//
// Alasan: image web dibangun tanpa akses ke service api (lihat Dockerfile),
// sehingga `force-cache` membuat halaman di-prerender dengan fallback
// "sedang tidak tersedia" dan konten DB tidak pernah muncul di deployment.
// Dengan `no-store`, Next merender halaman secara dinamis lewat api:8080 dan
// data selalu sinkron dengan PostgreSQL. Kembalikan ke "force-cache" hanya
// bila sengaja membangun snapshot statis dan API hidup saat build.
const contentCache: RequestCache = "no-store";

export async function requestBackend(
  baseUrl: string,
  path: string,
  fetcher: BackendFetch = fetch,
): Promise<BackendResult> {
  try {
    const url = new URL(path, `${baseUrl.replace(/\/$/, "")}/`).toString();
    const response = await fetcher(url, {
      cache: contentCache,
      headers: {
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return { ok: false, reason: "http" };
    return { ok: true, value: await response.json() };
  } catch (error) {
    return {
      ok: false,
      reason: error instanceof SyntaxError ? "invalid-json" : "network",
    };
  }
}
