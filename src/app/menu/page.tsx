import type { Metadata } from "next";
import Image from "next/image";
import { ArrowRightIcon } from "@phosphor-icons/react/dist/ssr";
import { categories, rupiah } from "@/content/site";
import { menuPrice } from "@/content/menu-presentation";
import { MenuExplorer } from "@/components/MenuExplorer";
import s from "./menu.module.css";

export const metadata: Metadata = {
  title: "Menu",
  description:
    "Jelajahi kopi, minuman, makanan, dan camilan Tentang Kopi by TREN. Temukan pilihan rasa dan harga menu lengkap.",
};

export default function MenuPage() {
  const signature = categories
    .flatMap((category) => category.items)
    .find((item) => item.id === "kopi-dingin-palm-sugar-coffee-latte")!;
  return (
    <main id="main" className={s.page} data-nav-surface="light">
      <div className={s.container}>
        <header className={s.intro}>
          <p className={s.smallLabel}>OUR MENU</p>
          <h1 lang="en">
            Coffee made for
            <br />
            <em>every kind of day.</em>
          </h1>
          <p className={s.introText} lang="en">
            From bold espresso to smooth, sweet lattes, discover your favorite
            cup at Kopi by Tren.
          </p>
        </header>
        <section className={s.featured} aria-labelledby="featured-menu-title">
          <div className={s.featuredImage}>
            <Image
              src="/images/menu/signature.webp"
              alt="Ilustrasi Palm Sugar Coffee Latte dengan lapisan kopi, susu, gula aren, dan es dalam gelas bening"
              fill
              preload
              sizes="(max-width: 767px) 100vw, 58vw"
            />
          </div>
          <div className={s.featuredCopy}>
            <p className={s.smallLabel}>KENALI PILIHAN RASA</p>
            <h2 id="featured-menu-title">
              Palm Sugar
              <br />
              <em>Coffee Latte</em>
            </h2>
            <p className={s.featuredDescription}>
              Kopi susu dengan sentuhan manis gula aren. Dingin, lembut, dan pas
              untuk menemani jeda.
            </p>
            <div className={s.featuredPrice}>
              <span aria-label={rupiah(signature.price)}>
                {menuPrice(signature)}
              </span>
              <div className={s.tags}>
                <span>Iced</span>
                <span>Coffee</span>
              </div>
            </div>
            <a className={s.textLink} href="#pilihan-menu">
              Temukan rasa lainnya{" "}
              <ArrowRightIcon size={19} aria-hidden="true" />
            </a>
          </div>
        </section>
        <p className={s.photoNote}>
          Foto produk merupakan ilustrasi penyajian. Harga dalam ribuan rupiah
          (K).
        </p>
        <MenuExplorer />
        <section className={s.fullMenu} aria-label="Daftar harga menu lengkap">
          <details>
            <summary>
              View Full Menu <ArrowRightIcon size={18} aria-hidden="true" />
            </summary>
            <div className={s.fullMenuGrid}>
              {categories.map((category) => (
                <section key={category.id}>
                  <h2>{category.label}</h2>
                  <dl>
                    {category.items.map((item) => (
                      <div key={item.id}>
                        <dt>{item.name}</dt>
                        <dd>
                          {rupiah(item.price)}
                          {item.maxPrice ? ` – ${rupiah(item.maxPrice)}` : ""}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ))}
            </div>
          </details>
        </section>
        <div className={s.closing}>
          <h2>
            Kopi, pertemuan,
            <br />
            <em>dan percakapan.</em>
          </h2>
          <a className={s.textLink} href="/kontak">
            Sampai bertemu di kedai{" "}
            <ArrowRightIcon size={20} aria-hidden="true" />
          </a>
        </div>
      </div>
    </main>
  );
}
