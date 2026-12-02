import "server-only";
import { requestBackend } from "./request-core";

export async function getBackendPayload(path: string) {
  const baseUrl = process.env.BACKEND_URL?.trim();
  if (!baseUrl) return { ok: false as const, reason: "configuration" as const };
  return requestBackend(baseUrl, path);
}
