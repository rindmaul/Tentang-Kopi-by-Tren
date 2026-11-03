import type { Metadata } from "next";
import Image from "next/image";
import { ArrowRightIcon } from "@phosphor-icons/react/dist/ssr";
import { ContentNotice } from "@/components/ContentNotice";
import { MenuExplorer } from "@/components/MenuExplorer";
import { menuPrice, rupiah } from "@/content/format";
import { findMenuItems, getMenu } from "@/content/menu";
import { getSite } from "@/content/site";
import s from "./menu.module.css";

export const metadata: Metadata = {
  title: "Menu",
  description:
    "Jelajahi kopi, minuman, makanan, dan camilan Tentang Kopi by TREN. Temukan pilihan rasa dan harga menu lengkap.",
};

export default async function MenuPage() {
  const [menuResult, siteResult] = await Promise.all([getMenu(), getSite()]);
  const categories = menuResult.data?.categories ?? [];
  const featuredId = siteResult.data?.featuredIds[0];
  const featured = featuredId
    ? findMenuItems(categories, [featuredId])[0]
    : undefined;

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
        {featured ? (
          <section className={s.featured} aria-labelledby="featured-menu-title">
            <div className={s.featuredImage}>
              {featured.photo && (
                <Image
                  src={featured.photo.src}
                  alt={`Ilustrasi penyajian ${featured.name}`}
                  fill
                  preload
                  sizes="(max-width: 767px) 100vw, 58vw"
                />
              )}
            </div>
            <div className={s.featuredCopy}>
              <p className={s.smallLabel}>KENALI PILIHAN RASA</p>
              <h2 id="featured-menu-title">{featured.name}</h2>
              {featured.description && (
                <p className={s.featuredDescription}>{featured.description}</p>
              )}
              <div className={s.featuredPrice}>
                <span aria-label={rupiah(featured.price)}>
                  {menuPrice(featured)}
                </span>
                <div className={s.tags}>
                  {featured.tags.map((tag) => (
                    <span key={tag}>{tag}</span>
                  ))}
                </div>
              </div>
              <a className={s.textLink} href="#pilihan-menu">
                Temukan rasa lainnya{" "}
                <ArrowRightIcon size={19} aria-hidden="true" />
              </a>
            </div>
          </section>
        ) : (
          <ContentNotice>
            {menuResult.error ??
              siteResult.error ??
              "Menu unggulan sedang tidak tersedia."}
          </ContentNotice>
        )}
        {menuResult.data && (
          <>
            <p className={s.photoNote}>
              Foto produk merupakan ilustrasi penyajian. Harga dalam ribuan
              rupiah (K).
            </p>
            <MenuExplorer categories={categories} />
            <section
              className={s.fullMenu}
              aria-label="Daftar harga menu lengkap"
            >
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
                              {item.maxPrice
                                ? ` – ${rupiah(item.maxPrice)}`
                                : ""}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </section>
                  ))}
                </div>
              </details>
            </section>
          </>
        )}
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
