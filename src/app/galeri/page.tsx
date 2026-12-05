import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeftIcon } from "@phosphor-icons/react/dist/ssr";
import { GalleryShowcase } from "@/components/GalleryShowcase";
import { TrenBackground } from "@/components/TrenBackground";
import { trenGalleryPhotos, trenGalleryStories } from "@/content/tren-gallery";
import s from "./gallery.module.css";

export const metadata: Metadata = { title: "Galeri TREN" };

export default function GalleryPage() {
  return (
    <main id="main" className={`inner-page ${s.galleryPage}`}>
      <TrenBackground forceScene="tren" showGlobe={false} />
      <div className={s.shell}>
        <header className={s.header}>
          <p className={s.eyebrow}>GALERI TREN</p>
          <h1>
            Dari banyak pertemuan,
            <br />
            satu tujuan TREN.
          </h1>
          <p className={s.intro}>
            Dokumentasi aktivitas, pertemuan, dan komunitas TREN di berbagai
            kota.
          </p>
        </header>
        <GalleryShowcase
          stories={trenGalleryStories}
          photos={trenGalleryPhotos}
        />
      </div>
      <nav className={s.backHome} aria-label="Navigasi galeri">
        <Link href="/#galeri-tren" scroll={false} className={s.backHomeLink}>
          <ArrowLeftIcon size={15} weight="bold" aria-hidden="true" />
          Kembali
        </Link>
      </nav>
    </main>
  );
}
