import Image from "next/image";
import s from "./CoffeeGallery.module.css";

const photos = {
  corner: {
    src: "/images/tentang-kopi-gallery/sudut-sofa.jpeg",
    alt: "Sudut sofa biru dan kursi rotan di bawah logo Tentang Kopi pada dinding kayu",
  },
  space: {
    src: "/images/tentang-kopi-gallery/area-kedai.jpeg",
    alt: "Meja dan kursi kayu di area duduk Tentang Kopi dengan bar kopi di belakangnya",
  },
  coffee: {
    src: "/images/tentang-kopi-gallery/bar-kopi.jpeg",
    alt: "Mesin espresso dan penggiling biji kopi di balik meja bar kayu",
  },
  conversation: {
    src: "/images/tentang-kopi-gallery/ruang-bertemu.jpeg",
    alt: "Sofa biru, kursi rotan, dan meja bundar kecil untuk berbincang di kedai",
  },
  wide: {
    src: "/images/tentang-kopi-gallery/suasana-kedai.jpeg",
    alt: "Area duduk Tentang Kopi dengan sofa, kursi rotan, meja kayu, dan logo kedai pada dinding",
  },
};

export function CoffeeGallery() {
  return (
    <main id="main" className={s.gallery} data-nav-surface="light">
      <div className={s.container}>
        <header className={s.intro}>
          <div>
            <p className={s.eyebrow}>GALERI TENTANG KOPI</p>
            <h1 lang="en">Our Space</h1>
            <p className={s.subtitle}>Ada cerita di setiap sudutnya.</p>
          </div>
          <p className={s.description}>
            Tempat untuk mengambil jeda, berbagi cerita, dan menikmati secangkir
            kopi. Kenali lebih dekat ruang yang menyambutmu di Tentang Kopi.
          </p>
        </header>

        <section className={s.collage} aria-label="Foto suasana Tentang Kopi">
          <figure className={`${s.photo} ${s.firstLandscape}`}>
            <Image
              src={photos.space.src}
              alt={photos.space.alt}
              fill
              preload
              sizes="(max-width: 767px) calc(100vw - 48px), (max-width: 1023px) 46vw, (max-width: 1536px) 38vw, 575px"
            />
          </figure>
          <figure className={`${s.photo} ${s.firstPortrait}`}>
            <Image
              src={photos.corner.src}
              alt={photos.corner.alt}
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
            <p>Kopi yang sama. Cerita yang berbeda.</p>
          </div>
          <figure className={`${s.photo} ${s.secondPortrait}`}>
            <Image
              src={photos.conversation.src}
              alt={photos.conversation.alt}
              fill
              sizes="(max-width: 767px) calc(100vw - 48px), (max-width: 1023px) 46vw, (max-width: 1536px) 19vw, 285px"
            />
          </figure>
          <figure className={`${s.photo} ${s.wide}`}>
            <Image
              src={photos.wide.src}
              alt={photos.wide.alt}
              fill
              sizes="(max-width: 767px) calc(100vw - 48px), (max-width: 1536px) 92vw, 1400px"
            />
          </figure>
        </section>
      </div>
    </main>
  );
}
