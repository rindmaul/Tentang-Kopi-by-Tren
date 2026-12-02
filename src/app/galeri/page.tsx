import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeftIcon } from "@phosphor-icons/react/dist/ssr";
import { GalleryShowcase } from "@/components/GalleryShowcase";
import { TrenBackground } from "@/components/TrenBackground";
import s from "./gallery.module.css";

export const metadata: Metadata = { title: "Galeri TREN" };

// Tambahkan foto cabang baru di sini. Setiap foto otomatis tampil besar secara bergantian kiri dan kanan.
const photos = [
  {
    src: "/images/foto-foto/foto%20foto/3%20foto%20TREN%20utama/foto%201.jpeg",
    alt: "Foto suasana TREN",
    title: "Ruang yang menyambut setiap koneksi.",
    copy: "Setiap cabang menjadi titik temu untuk aktivitas, percakapan, dan peluang baru.",
    position: "95% 0%",
  },
  {
    src: "/images/foto-foto/foto%20foto/Galeri%20Tren/foto%208.jpeg",
    alt: "Foto suasana TREN",
    title: "Tempat untuk bertemu dan bertumbuh.",
    copy: "Suasana yang dibangun untuk berbagi ide, pengalaman, dan langkah berikutnya bersama.",
    position: "90% 0%",
  },
  {
    src: "/images/foto-foto/foto%20foto/3%20foto%20TREN%20utama/foto%203%20perangkat%20tren.jpeg",
    alt: "Foto perangkat TREN",
    title: "Cerita yang terus bergerak.",
    copy: "Galeri ini dapat terus bertambah seiring hadirnya aktivitas dan cabang TREN berikutnya.",
    position: "85% 50%",
  },
] as const;

const galleryGrid = [
  [
    "/images/foto-foto/foto%20foto/Galeri%20Tren/foto%205.jpeg",
    "Presentasi di depan para peserta dengan logo TREN di dinding",
  ],
  [
    "/images/foto-foto/foto%20foto/Galeri%20Tren/foto%206.jpeg",
    "Presentasi program Ambassador TREN di depan layar",
  ],
  [
    "/images/foto-foto/foto%20foto/Galeri%20Tren/foto%207.jpeg",
    "Para peserta duduk mengikuti acara TREN",
  ],
  [
    "/images/foto-foto/foto%20foto/Galeri%20Tren/foto%208.jpeg",
    "Foto bersama peserta dan pembicara acara TREN",
  ],
  [
    "/images/foto-foto/foto%20foto/Galeri%20Tren/foto%209.jpeg",
    "Presentasi TREN di depan peserta yang duduk",
  ],
  [
    "/images/foto-foto/foto%20foto/Galeri%20Tren/foto%2010.jpeg",
    "Presentasi tabel potensi bonus residual TREN",
  ],
  [
    "/images/foto-foto/foto%20foto/Galeri%20Tren/foto%2011.jpeg",
    "Presentasi Chairman TREN di depan peserta",
  ],
  [
    "/images/foto-foto/foto%20foto/Galeri%20Tren/foto%201.jpeg",
    "Sudut dinding kayu dengan logo TREN dan kursi kayu",
    "50% 0%",
  ],
  [
    "/images/foto-foto/foto%20foto/Galeri%20Tren/foto%202.jpeg",
    "Ruang presentasi dengan layar TV dan logo TREN di pilar",
  ],
  [
    "/images/foto-foto/foto%20foto/Galeri%20Tren/foto%203.jpeg",
    "Ruang pertemuan dengan TV, kursi, dan logo TREN di dinding",
  ],
  [
    "/images/foto-foto/foto%20foto/Galeri%20Tren/foto%204.jpeg",
    "Deretan kursi dengan logo TREN di dinding hitam",
    "85% 50%",
  ],
  [
    "/images/foto-foto/foto%20foto/Galeri%20Tren/12.jpeg",
    "Diskusi kerja dengan laptop di kedai",
  ],
  [
    "/images/foto-foto/foto%20foto/Galeri%20Tren/13.jpeg",
    "Area balkon dengan tempat duduk santai",
  ],
] as const;

export default function GalleryPage() {
  return (
    <main id="main" className={`inner-page ${s.galleryPage}`}>
      <TrenBackground forceScene="tren" showGlobe={false} />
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
      <nav className={s.backHome} aria-label="Navigasi galeri">
        <Link href="/#space" className={s.backHomeLink}>
          <ArrowLeftIcon size={15} weight="bold" aria-hidden="true" />
          Kembali
        </Link>
      </nav>
    </main>
  );
}
