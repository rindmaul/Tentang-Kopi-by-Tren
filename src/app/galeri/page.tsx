import type { Metadata } from "next";
import Image from "next/image";
import { GalleryShowcase } from "@/components/GalleryShowcase";
import { TrenBackground } from "@/components/TrenBackground";
import s from "./gallery.module.css";

export const metadata: Metadata = { title: "Galeri TREN" };

// Tambahkan foto cabang baru di sini. Setiap foto otomatis tampil besar secara bergantian kiri dan kanan.
const photos = [
  {
    src: "/images/outlet.png",
    alt: "Placeholder foto eksterior kantor cabang TREN",
    title: "Ruang yang menyambut setiap koneksi.",
    copy: "Setiap cabang menjadi titik temu untuk aktivitas, percakapan, dan peluang baru.",
  },
  {
    src: "/images/interior.png",
    alt: "Placeholder foto suasana kantor cabang TREN",
    title: "Tempat untuk bertemu dan bertumbuh.",
    copy: "Suasana yang dibangun untuk berbagi ide, pengalaman, dan langkah berikutnya bersama.",
  },
  {
    src: "/images/counter.png",
    alt: "Placeholder foto aktivitas kantor cabang TREN",
    title: "Cerita yang terus bergerak.",
    copy: "Galeri ini dapat terus bertambah seiring hadirnya aktivitas dan cabang TREN berikutnya.",
  },
] as const;

// Template sembilan foto untuk koleksi tambahan. Ganti sumber dan alt setiap item saat dokumentasi cabang siap.
const galleryGrid = [
  ["/images/outlet.png", "Placeholder foto fasad kantor cabang TREN"],
  ["/images/interior.png", "Placeholder foto ruang kantor cabang TREN"],
  ["/images/counter.png", "Placeholder foto aktivitas kantor cabang TREN"],
  ["/images/bg dasboard.jpeg", "Placeholder foto suasana cabang TREN"],
  ["/images/coffee-landscape.png", "Placeholder foto area pertemuan TREN"],
  ["/images/coffee-world-v2.png", "Placeholder foto kegiatan komunitas TREN"],
  ["/images/tentang-kopi-pixel-hero.png", "Placeholder foto detail ruang TREN"],
  ["/images/product-americano.png", "Placeholder foto produk di cabang TREN"],
  ["/images/product-cafe-latte.png", "Placeholder foto aktivitas layanan TREN"],
] as const;

export default function GalleryPage() {
  return (
    <main id="main" className={`inner-page ${s.galleryPage}`}>
      <TrenBackground forceScene="tren" />
      <header className={`container page-intro ${s.intro}`}>
        <span className="eyebrow">GALERI TREN</span>
        <h1>
          Cerita dari
          <br />
          berbagai ruang.
        </h1>
        <p>
          Dokumentasi aktivitas, pertemuan, dan komunitas TREN dari berbagai
          kota.
        </p>
      </header>
      <div className={`container ${s.showcase}`}>
        <GalleryShowcase photos={photos} />
      </div>
      <section className={`container ${s.archive}`} aria-labelledby="gallery-grid-title">
        <header className={s.archiveHeading}>
          <span>KOLEKSI GALERI</span>
          <h2 id="gallery-grid-title">Momen yang menghubungkan.</h2>
        </header>
        <div className={s.archiveGrid}>
          {galleryGrid.map(([src, alt]) => (
            <figure className={s.archivePhoto} key={src}>
              <Image
                src={src}
                alt={alt}
                fill
                sizes="(max-width: 767px) 100vw, (max-width: 1100px) 33vw, 30vw"
              />
            </figure>
          ))}
        </div>
      </section>
    </main>
  );
}
