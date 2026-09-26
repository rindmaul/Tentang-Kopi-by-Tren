import type { Metadata } from "next";
import Image from "next/image";
import { GalleryShowcase } from "@/components/GalleryShowcase";
import { TrenBackground } from "@/components/TrenBackground";
import s from "./gallery.module.css";

export const metadata: Metadata = { title: "Galeri TREN" };

// Tambahkan foto cabang baru di sini. Setiap foto otomatis tampil besar secara bergantian kiri dan kanan.
const photos = [
  {
    src: "/images/foto-foto/foto%20foto/3%20foto%20TREN%20utama/WhatsApp%20Image%202026-09-26%20at%2009.26.51.jpeg",
    alt: "Foto suasana TREN",
    title: "Ruang yang menyambut setiap koneksi.",
    copy: "Setiap cabang menjadi titik temu untuk aktivitas, percakapan, dan peluang baru.",
    position: "50% 0%",
  },
  {
    src: "/images/foto-foto/foto%20foto/3%20foto%20TREN%20utama/WhatsApp%20Image%202026-09-26%20at%2009.26.56.jpeg",
    alt: "Foto suasana TREN",
    title: "Tempat untuk bertemu dan bertumbuh.",
    copy: "Suasana yang dibangun untuk berbagi ide, pengalaman, dan langkah berikutnya bersama.",
    position: "60% 0%",
  },
  {
    src: "/images/foto-foto/foto%20foto/3%20foto%20TREN%20utama/WhatsApp%20Image%202026-09-26%20at%2009.26.563.jpeg",
    alt: "Foto suasana TREN",
    title: "Cerita yang terus bergerak.",
    copy: "Galeri ini dapat terus bertambah seiring hadirnya aktivitas dan cabang TREN berikutnya.",
    position: "85% 50%",
  },
] as const;

const galleryGrid = [
  [
    "/images/foto-foto/foto%20foto/Galeri%20Tren/WhatsApp%20Image%202026-09-26%20at%2009.26.36.jpeg",
    "Dokumentasi suasana TREN",
  ],
  [
    "/images/foto-foto/foto%20foto/Galeri%20Tren/WhatsApp%20Image%202026-09-26%20at%2009.26.50.jpeg",
    "Dokumentasi suasana TREN",
  ],
  [
    "/images/foto-foto/foto%20foto/Galeri%20Tren/WhatsApp%20Image%202026-09-26%20at%2009.26.53.jpeg",
    "Dokumentasi suasana TREN",
    "50% 0%",
  ],
  [
    "/images/foto-foto/foto%20foto/Galeri%20Tren/WhatsApp%20Image%202026-09-26%20at%2009.26.56.jpeg",
    "Dokumentasi suasana TREN",
  ],
  [
    "/images/foto-foto/foto%20foto/Galeri%20Tren/WhatsApp%20Image%202026-09-26%20at%2009.26.563.jpeg",
    "Dokumentasi suasana TREN",
    "90% 50%",
  ],
  [
    "/images/foto-foto/foto%20foto/Galeri%20Tren/WhatsApp%20Image%202026-09-26%20at%2017.11.13.jpeg",
    "Dokumentasi suasana TREN",
  ],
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
      <section
        className={`container ${s.archive}`}
        aria-labelledby="gallery-grid-title"
      >
        <header className={s.archiveHeading}>
          <span>KOLEKSI GALERI</span>
          <h2 id="gallery-grid-title">Momen yang menghubungkan.</h2>
        </header>
        <div className={s.archiveGrid}>
          {galleryGrid.map(([src, alt, position]) => (
            <figure className={s.archivePhoto} key={src}>
              <Image
                src={src}
                alt={alt}
                fill
                sizes="(max-width: 767px) 100vw, (max-width: 1100px) 33vw, 30vw"
                style={position ? { objectPosition: position } : undefined}
              />
            </figure>
          ))}
        </div>
      </section>
    </main>
  );
}
