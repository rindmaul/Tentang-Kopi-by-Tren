import Image from "next/image";
import Link from "next/link";
import { ArrowUpRightIcon } from "@phosphor-icons/react/dist/ssr";
import { Visit } from "@/components/Shared";
import { CoffeeJourney } from "@/components/CoffeeJourney";
import { CoffeeFlavors } from "@/components/CoffeeFlavors";
import { CoffeeRitual } from "@/components/CoffeeRitual";
import { MenuPhoto } from "@/components/MenuPhoto";
import { ContentNotice } from "@/components/ContentNotice";
import { rupiah } from "@/content/format";
import { findMenuItems, getMenu } from "@/content/menu";
import { getSite } from "@/content/site";
import s from "./landing.module.css";
import { TrenProduct } from "@/components/TrenProduct";
import { TrenStory } from "@/components/TrenStory";
import { TrenPartnership } from "@/components/TrenPartnership";
import { TrenBackground } from "@/components/TrenBackground";
import { HeroStage } from "@/components/HeroStage";
import { Panels } from "@/components/Panels";
import { SmoothScroll } from "@/components/SmoothScroll";
import { ScrollReveal } from "@/components/ScrollReveal";

const moments = [
  {
    word: "meet.",
    copy: "Sofa dan meja bundar untuk obrolan santai.",
    src: "/images/tentang-kopi-gallery/sudut-sofa.jpeg",
    alt: "Sudut sofa biru dan kursi rotan di bawah logo Tentang Kopi pada dinding kayu",
    sizes: "(max-width:767px) 100vw, 34vw",
  },
  {
    word: "work.",
    copy: "Meja kayu untuk fokus sejenak.",
    src: "/images/tentang-kopi-gallery/area-kedai.jpeg",
    alt: "Meja dan kursi kayu di area duduk Tentang Kopi dengan bar kopi di belakangnya",
    sizes: "(max-width:767px) 100vw, 50vw",
  },
  {
    word: "connect.",
    copy: "Bar kopi, tempat banyak percakapan dimulai.",
    src: "/images/tentang-kopi-gallery/bar-kopi.jpeg",
    alt: "Mesin espresso dan penggiling biji kopi di balik meja bar kayu",
    sizes: "(max-width:767px) 100vw, 50vw",
  },
];

export default async function Home() {
  const [menuResult, siteResult] = await Promise.all([getMenu(), getSite()]);
  const categories = menuResult.data?.categories ?? [];
  const site = siteResult.data;
  const featured = site ? findMenuItems(categories, site.featuredIds) : [];
  const featuredReady = !!site && featured.length === site.featuredIds.length;
  const featuredMenu = featured.map((item, i) => ({
    ...item,
    tag:
      i === 0
        ? `Signature · ${categories.find((category) => category.id === item.categoryId)?.label ?? ""}`
        : (categories.find((category) => category.id === item.categoryId)
            ?.label ?? ""),
  }));
  return (
    <main id="main" className={s.page}>
      <SmoothScroll />
      <HeroStage
        sources={[{ src: "/videos/hero-timelapse.mp4", type: "video/mp4" }]}
        poster="/images/hero-poster.jpg"
        posterAlt="Mesin kopi dan penggiling di kafe, dengan pintu kaca di belakangnya"
        fallbackStills={[
          "/images/hero-siang.jpg",
          "/images/hero-senja.jpg",
          "/images/hero-malam.jpg",
        ]}
      >
        <Panels />
      </HeroStage>
      <section className={s.trenWorld} aria-label="Dunia TREN">
        <TrenBackground />
        <TrenStory />
        <TrenProduct />
        <TrenPartnership />
      </section>
      <CoffeeJourney />
      <CoffeeFlavors categories={categories} />
      <CoffeeRitual />
      <ScrollReveal>
        <section
          id="menu"
          className={s.menu}
          aria-labelledby="menu-title"
          data-nav-surface="light"
        >
          <div className={s.menuHead}>
            <div>
              <p className={s.label} data-reveal="fade-up">
                DI MEJA KOPI
              </p>
              <h2 id="menu-title" data-reveal-title="true">
                <span data-reveal="mask">
                  <span>Ada teman</span>
                </span>{" "}
                <span data-reveal="mask" data-reveal-delay="0.12">
                  <span>untuk setiap cerita</span>
                </span>
              </h2>
            </div>
            <div className={s.menuIntro}>
              <p data-reveal="fade-up" data-reveal-delay="1.2">
                Kopi, non-kopi, dan makanan. Pilih yang paling pas untuk harimu.
              </p>
              <div
                className={s.actions}
                data-reveal="fade-up"
                data-reveal-delay="1.2"
              >
                <Link href="/menu" className={`button ${s.cta}`}>
                  Lihat Menu Lengkap
                  <ArrowUpRightIcon size={18} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
          {featuredReady ? (
            <ul className={s.featured} data-reveal-step="0.12">
              {featuredMenu.map((item, index) => (
                <li
                  key={item.id}
                  data-reveal="fade-up"
                  data-reveal-order={index}
                >
                  <Link href={`/menu#${item.id}`} className={s.featuredCard}>
                    <div className={s.featuredPhoto}>
                      {item.photo && (
                        <MenuPhoto photo={item.photo} name={item.name} />
                      )}
                    </div>
                    <div className={s.featuredBody}>
                      <p className={s.featuredTag}>{item.tag}</p>
                      <h3>{item.name}</h3>
                      <p>{item.description}</p>
                    </div>
                    <div className={s.featuredFoot}>
                      <span>{rupiah(item.price)}</span>
                      <span className={s.arrow} aria-hidden="true">
                        <ArrowUpRightIcon size={18} />
                      </span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <ContentNotice>
              {menuResult.error ??
                siteResult.error ??
                "Pilihan menu unggulan sedang tidak tersedia."}
            </ContentNotice>
          )}
        </section>
      </ScrollReveal>
      <ScrollReveal threshold={0} rootMargin="0px 0px -15% 0px">
        <section
          id="space"
          className={s.space}
          aria-labelledby="space-title"
          data-nav-surface="light"
        >
          <div>
            <p className={s.label} data-reveal="fade-up">
              SPACE & COMMUNITY
            </p>
            <h2 id="space-title" data-reveal-title="true">
              <span data-reveal="mask">
                <span>Satu tempat.</span>
              </span>{" "}
              <span data-reveal="mask" data-reveal-delay="0.12">
                <span>
                  <em>Banyak cerita</em>
                </span>
              </span>
            </h2>
          </div>
          <ul className={s.moments} data-reveal-step="0.15">
            {moments.map((moment, index) => (
              <li
                key={moment.word}
                data-reveal="rise"
                data-reveal-order={index}
                style={{ "--i": index } as React.CSSProperties}
              >
                <figure>
                  <Image
                    src={moment.src}
                    alt={moment.alt}
                    fill
                    sizes={moment.sizes}
                  />
                  <figcaption>
                    <span>{moment.word}</span>
                    {moment.copy}
                  </figcaption>
                </figure>
              </li>
            ))}
          </ul>
        </section>
        <figure className={s.storefront} data-nav-surface="light">
          <div data-reveal="rise">
            <div className={s.storefrontPhoto}>
              <Image
                src="/images/ruko-tentang-kopi.png"
                alt="Tampak depan ruko Tentang Kopi by TREN dengan kanopi hijau"
                width={1672}
                height={941}
                sizes="(max-width:767px) 100vw, 84vw"
              />
            </div>
          </div>
          <figcaption data-reveal="fade-up" data-reveal-delay="0.15">
            Cari kanopi hijau dan papan Tentang Kopi by TREN di deretan Ruko
            Allerton Lane.
          </figcaption>
        </figure>
      </ScrollReveal>
      <ScrollReveal>
        <Visit reveal />
      </ScrollReveal>
    </main>
  );
}
