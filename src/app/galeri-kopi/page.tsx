import type { Metadata } from "next";
import { CoffeeGallery } from "@/components/CoffeeGallery";

export const metadata: Metadata = {
  title: "Galeri Tentang Kopi",
  description:
    "Lihat sudut kedai, ruang untuk berbincang, dan bar kopi di Tentang Kopi by TREN.",
};

export default function CoffeeGalleryPage() {
  return <CoffeeGallery />;
}
