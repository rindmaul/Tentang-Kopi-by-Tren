import siteData from "../../backend/internal/catalog/data/site.json";

// Nomor WhatsApp resmi admin Tentang Kopi, dibaca dari seed situs yang sama
// dengan backend agar tautan navbar dan data situs tetap satu sumber.
export const WHATSAPP_CONTACT_URL: string | null = siteData.whatsapp;

const CONTACT_MESSAGE = "Halo Tentang Kopi, saya ingin bertanya.";

export function whatsappContactHref() {
  if (!WHATSAPP_CONTACT_URL) return null;
  return `${WHATSAPP_CONTACT_URL}?text=${encodeURIComponent(CONTACT_MESSAGE)}`;
}
