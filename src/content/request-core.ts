export type BackendResult =
  | { ok: true; value: unknown }
  | { ok: false; reason: "network" | "http" | "invalid-json" };

export type BackendFetch = (
  input: string,
  init: RequestInit,
) => Promise<Response>;

const buildCacheToken = `${process.pid}-${Date.now()}`;

export async function requestBackend(
  baseUrl: string,
  path: string,
  fetcher: BackendFetch = fetch,
): Promise<BackendResult> {
  try {
    const url = new URL(path, `${baseUrl.replace(/\/$/, "")}/`).toString();
    const response = await fetcher(url, {
      cache: "force-cache",
      headers: {
        Accept: "application/json",
        "X-Frontend-Build": buildCacheToken,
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
