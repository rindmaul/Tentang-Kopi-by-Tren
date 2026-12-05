// Client-safe seed snapshot for the existing reservation prototype.
// Public content pages use the server-side API loaders in menu.ts and site.ts.
import menuData from "../../backend/internal/catalog/data/menu.json";
import siteData from "../../backend/internal/catalog/data/site.json";
import type { Site } from "./types";

export { rupiah } from "./format";

export type MenuItem = {
  id: string;
  name: string;
  price: number;
  maxPrice?: number;
  note?: string;
};
export type MenuCategory = { id: string; label: string; items: MenuItem[] };
export const categories: MenuCategory[] = menuData;

const business: Site = siteData;
const whatsappNumber = business.whatsapp
  ? new URL(business.whatsapp).pathname.replace(/\D/g, "") || null
  : null;
export const site = { ...business, whatsappNumber };
