import Image from "next/image";
import Link from "next/link";
import { ArrowLeftIcon } from "@phosphor-icons/react/dist/ssr";
import { coffeeGalleryPhotos as photos } from "@/content/coffee-gallery";
import { CoffeeGalleryStories } from "./CoffeeGalleryStories";
import s from "./CoffeeGallery.module.css";

export function CoffeeGallery() {
  return (
    <main id="main" className={s.gallery} data-nav-surface="light">
      <div className={s.container}>
        <header className={s.intro}>
          <div>
            <Link href="/#space" scroll={false} className={s.backLink}>
              <ArrowLeftIcon size={14} weight="bold" aria-hidden="true" />
              Kembali
            </Link>
            <p className={s.eyebrow}>GALERI TENTANG KOPI</p>
            <h1 lang="en">Our Space</h1>
          </div>
          <p className={s.description}>
            Tempat untuk mengambil jeda, berbagi cerita, dan menikmati secangkir
            kopi. Kenali lebih dekat ruang yang menyambutmu di Tentang Kopi.
          </p>
        </header>

        <section className={s.collage} aria-label="Foto suasana Tentang Kopi">
          <figure className={`${s.photo} ${s.firstLandscape}`}>
            <Image
              src={photos.interior.src}
              alt={photos.interior.alt}
              fill
              preload
              sizes="(max-width: 767px) calc(100vw - 48px), (max-width: 1023px) 46vw, (max-width: 1536px) 38vw, 575px"
            />
          </figure>
          <figure className={`${s.photo} ${s.firstPortrait}`}>
            <Image
              src={photos.sofaWomen.src}
              alt={photos.sofaWomen.alt}
              fill
              sizes="(max-width: 767px) calc(100vw - 48px), (max-width: 1023px) 46vw, (max-width: 1536px) 19vw, 285px"
            />
          </figure>
          <figure className={`${s.photo} ${s.secondLandscape}`}>
            <Image
              src={photos.coffee.src}
              alt={photos.coffee.alt}
              fill
              sizes="(max-width: 767px) calc(100vw - 48px), (max-width: 1023px) 46vw, (max-width: 1536px) 30vw, 460px"
            />
          </figure>
          <div className={s.statement}>
            <h2 lang="en">
              <em>The corners,</em>
              <br />
              the conversations,
              <br />
              <em>the coffee.</em>
            </h2>
          </div>
          <figure className={`${s.photo} ${s.secondPortrait}`}>
            <Image
              src={photos.barTalk.src}
              alt={photos.barTalk.alt}
              fill
              sizes="(max-width: 767px) calc(100vw - 48px), (max-width: 1023px) 46vw, (max-width: 1536px) 19vw, 285px"
            />
          </figure>
          <figure className={`${s.photo} ${s.wide}`}>
            <Image
              src={photos.panorama.src}
              alt={photos.panorama.alt}
              fill
              sizes="(max-width: 767px) calc(100vw - 48px), (max-width: 1536px) 92vw, 1400px"
            />
          </figure>
        </section>

        <CoffeeGalleryStories />
      </div>
    </main>
  );
}
