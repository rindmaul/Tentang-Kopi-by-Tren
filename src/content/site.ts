import "server-only";
import { cache } from "react";
import { parseSite } from "./api-parse";
import { getBackendPayload } from "./request";
import type { ContentResult, Site } from "./types";

const unavailable =
  "Informasi lokasi sedang tidak tersedia. Silakan coba kembali nanti.";

export const getSite = cache(async (): Promise<ContentResult<Site>> => {
  const response = await getBackendPayload("/v1/site");
  if (!response.ok) return { data: null, error: unavailable };
  const data = parseSite(response.value);
  return data ? { data, error: null } : { data: null, error: unavailable };
});
