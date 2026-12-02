import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
} from "@phosphor-icons/react/dist/ssr";
import { ContentNotice } from "@/components/ContentNotice";
import { MenuExplorer } from "@/components/MenuExplorer";
import { MenuMotion } from "@/components/MenuMotion";
import { MenuWave } from "@/components/MenuWave";
import { WAVE_PHASE } from "@/components/menu-waves";
import { menuPrice, spokenPrice } from "@/content/format";
import { findMenuItems, getMenu } from "@/content/menu";
import { buildMenuSections } from "@/content/menu-layout";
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
  const featuredIds = siteResult.data?.featuredIds ?? [];
  const [featured] = findMenuItems(categories, featuredIds.slice(0, 1));
  const sections = buildMenuSections(categories, featuredIds);

  return (
    <main id="main" className={s.page} data-nav-surface="light">
      <div className={s.daylightWrap} aria-hidden="true">
        <div className={s.daylightView}>
          <div className={s.daylight} data-menu-daylight="">
            <Image
              src="/images/hero/daylight-shadow.webp"
              alt=""
              fill
              sizes="115vw"
            />
          </div>
        </div>
      </div>

      <div className={s.content}>
        <header className={`${s.hero} ${s.wrap}`}>
          <Link href="/#menu" className={s.backLink}>
            <ArrowLeftIcon size={14} weight="bold" aria-hidden="true" />
            Kembali
          </Link>
          <p className={s.eyebrow}>Menu kedai</p>
          <div
            className={s.giant}
            data-word="Menu"
            data-menu-giant=""
            aria-hidden="true"
          />
          <div className={s.heroCopy}>
            <h1>
              Kopi untuk
              <br />
              <em>segala suasana hari.</em>
            </h1>
            <p className={s.heroIntro}>
              Dari espresso yang tegas sampai latte yang manis dan lembut. Pilih
              minumanmu, lalu pilih mau dingin atau hangat.
            </p>
          </div>
          {featured && (
            <section
              className={s.featured}
              aria-labelledby="featured-menu-title"
            >
              <div className={s.featuredImg}>
                {featured.photo && (
                  <Image
                    src={featured.photo.src}
                    alt={`Ilustrasi penyajian ${featured.name}`}
                    fill
                    loading="eager"
                    fetchPriority="high"
                    sizes="(min-width: 1240px) 640px, (min-width: 900px) 56vw, 100vw"
                  />
                )}
              </div>
              <div className={s.featuredCopy}>
                <p className={s.eyebrow}>Signature kedai</p>
                <h2 id="featured-menu-title">{featured.name}</h2>
                {featured.description && <p>{featured.description}</p>}
                <span className={s.featuredPrice}>
                  <span aria-hidden="true">{menuPrice(featured)}</span>
                  <span className={s.srOnly}>{spokenPrice(featured)}</span>
                </span>
                <a className={s.textLink} href="#kopi">
                  Lihat semua kopi{" "}
                  <ArrowRightIcon size={18} aria-hidden="true" />
                </a>
              </div>
            </section>
          )}
        </header>

        {menuResult.data ? (
          <MenuExplorer sections={sections} />
        ) : (
          <div className={`${s.wrap} ${s.notice}`}>
            <ContentNotice>{menuResult.error}</ContentNotice>
          </div>
        )}

        <section
          className={`${s.zone} ${s.closing}`}
          aria-labelledby="menu-closing-title"
        >
          <MenuWave edge="top" phase={2 * WAVE_PHASE} />
          <div className={s.wrap}>
            <h2
              id="menu-closing-title"
              className={s.fillword}
              data-menu-fill=""
            >
              Kopi, pertemuan,
              <br />
              <em>dan percakapan.</em>
            </h2>
            <p>
              Foto produk merupakan ilustrasi penyajian. Harga dalam ribuan
              rupiah (K).
            </p>
            <Link className={s.textLink} href="/kontak">
              Sampai bertemu di kedai{" "}
              <ArrowRightIcon size={18} aria-hidden="true" />
            </Link>
          </div>
        </section>
      </div>

      <div className={s.grainWrap} aria-hidden="true">
        <div className={s.grain} />
      </div>
      <MenuMotion />
    </main>
  );
}
