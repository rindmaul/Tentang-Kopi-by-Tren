import "server-only";
import { cache } from "react";
import { parseMenuResponse } from "./api-parse";
import { getBackendPayload } from "./request";
import type { ContentResult, MenuCategory, MenuResponse } from "./types";

const unavailable = "Menu sedang tidak tersedia. Silakan coba kembali nanti.";

export const getMenu = cache(async (): Promise<ContentResult<MenuResponse>> => {
  const response = await getBackendPayload("/v1/menu");
  if (!response.ok) return { data: null, error: unavailable };
  const data = parseMenuResponse(response.value);
  return data ? { data, error: null } : { data: null, error: unavailable };
});

export function findMenuItems(categories: MenuCategory[], ids: string[]) {
  const index = new Map(
    categories
      .flatMap((category) => category.items)
      .map((item) => [item.id, item]),
  );
  return ids.flatMap((id) => {
    const item = index.get(id);
    return item ? [item] : [];
  });
}
