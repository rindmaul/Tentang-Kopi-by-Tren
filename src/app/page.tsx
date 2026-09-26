import Image from "next/image";
import Link from "next/link";
import { Visit } from "@/components/Shared";
import { CoffeeJourney } from "@/components/CoffeeJourney";
import { CoffeeFlavors } from "@/components/CoffeeFlavors";
import { featured, rupiah, site } from "@/content/site";
import s from "./landing.module.css";
import { TrenProduct } from "@/components/TrenProduct";
import { TrenStory } from "@/components/TrenStory";
import { TrenPartnership } from "@/components/TrenPartnership";
import { TrenBackground } from "@/components/TrenBackground";
export default function Home() {
  return (
    <main id="main" className={s.page}>
      <section id="beranda" className={s.hero} aria-labelledby="hero-title">
        <Image
          src="/images/outlet-senja.png"
          alt="Tampak depan Tentang Kopi by TREN saat senja dengan lampu kedai yang hangat"
          fill
          preload
          sizes="(max-width: 767px) max(1350px, 178svh), 100vw"
          className={s.heroImage}
        />
        <div className={s.shade} />
        <div
          className={s.heroNavSurface}
          data-nav-surface="dark"
          aria-hidden="true"
        />
        <div className={s.heroCopy}>
          <h1 id="hero-title">
            <Image
              src="/images/logo tk x tren center.png"
              alt="Tentang Kopi by TREN"
              width={3137}
              height={1006}
              priority
            />
          </h1>
          <a
            className={s.scrollMouse}
            href="#tren"
            aria-label="Scroll ke chapter TREN"
          >
            <span aria-hidden="true" />
          </a>
          <p className={s.heroScroll} aria-hidden="true">
            SCROLL KE BAWAH
          </p>
        </div>
        <p className={s.heroLocation}>Tangerang Selatan</p>
        <div id="hero-end" className={s.heroEnd} />
      </section>
      <section className={s.trenWorld} aria-label="Dunia TREN">
        <TrenBackground />
        <TrenStory />
        <TrenProduct />
        <TrenPartnership />
      </section>
      <CoffeeJourney />
      <CoffeeFlavors />
      <section id="proses" className={s.process}>
        <p className={s.label}>DARI BIJI KE CANGKIR</p>
        <h2>
          Hal kecil.
          <br />
          Bagian dari setiap seduhan.
        </h2>
        <div className={s.steps}>
          {[
            ["Biji", "Awal dari karakter secangkir kopi."],
            ["Giling", "Membuka aroma sebelum diseduh."],
            ["Seduh", "Saat air dan kopi bertemu."],
            ["Nikmati", "Sisakan waktu untuk satu tegukan lagi."],
          ].map(([title, copy]) => (
            <div key={title}>
              <h3>{title}</h3>
              <p>{copy}</p>
            </div>
          ))}
        </div>
        <div
          className={s.processFadeSurface}
          data-nav-surface="light"
          aria-hidden="true"
        />
      </section>
      <section id="menu" className={s.menu}>
        <div>
          <p className={s.label}>DI MEJA KOPI</p>
          <h2>
            Ada teman
            <br />
            untuk setiap cerita.
          </h2>
          <p>
            Kopi, non-kopi, dan makanan.
            <br />
            Pilih yang paling pas untuk harimu.
          </p>
        </div>
        <div className={s.menuList}>
          {featured.map((item) => (
            <Link href="/menu" key={item.id}>
              <h3>{item.name}</h3>
              <span>{rupiah(item.price)}</span>
              <span>↗</span>
            </Link>
          ))}
          <Link href="/menu" className={s.button}>
            Lihat Menu ↗
          </Link>
        </div>
      </section>
      <section id="space" className={s.space}>
        <div className={s.spaceLayout}>
          <div className={s.spaceStory}>
            <p className={s.label}>SPACE & COMMUNITY</p>
            <h2>
              Satu tempat.
              <br />
              <em>Banyak cerita.</em>
            </h2>
            <div className={s.spaceBottom}>
              <p>
                Datang sendiri, ajak teman, atau mulai percakapan baru. Temukan
                cerita dan kabar dari kedai melalui Instagram kami.
              </p>
              <a href={site.instagram} className={s.button}>
                Ikuti cerita kedai ↗
              </a>
            </div>
            <p className={s.words}>meet. work. connect.</p>
          </div>
          <div className={s.spaceGallery}>
            <figure className={s.spaceMainPhoto}>
              <div className={s.spacePhotoFrame}>
                <Image
                  src="/images/interior.png"
                  alt="Area duduk kedai dengan kursi, meja kecil, dan logo Tentang Kopi pada dinding kayu"
                  fill
                  sizes="(max-width:767px) 100vw, 48vw"
                />
              </div>
              <figcaption>Sudut untuk bertemu.</figcaption>
            </figure>
            <figure className={s.spaceDetailPhoto}>
              <div className={s.spacePhotoFrame}>
                <Image
                  src="/images/counter.png"
                  alt="Meja dan area bar kopi dengan lampu gantung di kedai Tentang Kopi"
                  fill
                  sizes="(max-width:767px) 55vw, 24vw"
                />
              </div>
              <figcaption>Di balik secangkir kopi.</figcaption>
            </figure>
            <span className={s.photoSource}>Suasana kedai · Google Maps</span>
          </div>
        </div>
      </section>
      <Visit dark />
    </main>
  );
}
