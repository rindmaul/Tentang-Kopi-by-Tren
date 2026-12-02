"use client";

import {
  Fragment,
  useDeferredValue,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import Image from "next/image";
import {
  ArrowRightIcon,
  MagnifyingGlassIcon,
  XIcon,
} from "@phosphor-icons/react";
import { menuPrice, shortPrice, spokenPrice } from "@/content/format";
import type {
  DrinkCard,
  ExtrasSection,
  ListSection,
  MenuSection,
  Serving,
  TileSection,
} from "@/content/menu-layout";
import type { MenuItem } from "@/content/types";
import { MenuPhotoImage } from "./MenuPhoto";
import { MenuWave } from "./MenuWave";
import { WAVE_PHASE } from "./menu-waves";
import s from "@/app/menu/menu.module.css";

type Sizes = { atlas: string; single: string };

// `sizes` untuk atlas = tiga kali lebar bingkai (atlas berisi 3×3 foto) dan
// untuk foto tunggal ±114% bingkai (lapisan foto dibuat lebih besar 7% tiap sisi).
const TILE: Sizes = {
  atlas: "(min-width: 1240px) 810px, (min-width: 900px) 66vw, 150vw",
  single: "(min-width: 1240px) 310px, (min-width: 900px) 25vw, 55vw",
};
const BIG: Sizes = {
  atlas: "(min-width: 1240px) 1500px, (min-width: 900px) 120vw, 210vw",
  single: "(min-width: 1240px) 520px, (min-width: 900px) 42vw, 75vw",
};
const THUMB: Sizes = { atlas: "192px", single: "64px" };
const PREVIEW: Sizes = { atlas: "1200px", single: "400px" };
/** Jeda antarkartu saat tombol Dingin/Hangat satu section ditekan. */
const STAGGER_MS = 45;

const cx = (...names: Array<string | false | null | undefined>) =>
  names.filter(Boolean).join(" ");
const motionOK = () =>
  window.matchMedia("(prefers-reduced-motion: no-preference)").matches;
const entriesOf = (section: MenuSection) =>
  section.kind === "tiles" ? section.cards : section.items;
const soleItem = (card: DrinkCard) => (card.iced ?? card.hot) as MenuItem;

export function MenuExplorer({ sections }: { sections: MenuSection[] }) {
  const [query, setQuery] = useState("");
  const term = useDeferredValue(query).trim().toLocaleLowerCase("id");
  const input = useRef<HTMLInputElement>(null);
  const match = (search: string) => !term || search.includes(term);
  const counts = new Map(
    sections.map((section) => [
      section.id,
      entriesOf(section).filter((entry) => match(entry.search)).length,
    ]),
  );
  const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
  const filtered = term.length > 0;
  useServingFromHash();

  return (
    <div>
      <div id="pilihan-menu" className={cx(s.wrap, s.tools)}>
        <svg className={s.ring} viewBox="0 0 300 300" aria-hidden="true">
          <defs>
            <filter
              id="menu-ring-rough"
              x="-10%"
              y="-10%"
              width="120%"
              height="120%"
            >
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.035"
                numOctaves={3}
                seed={5}
                result="n"
              />
              <feDisplacementMap in="SourceGraphic" in2="n" scale={16} />
            </filter>
          </defs>
          <g filter="url(#menu-ring-rough)" fill="none" stroke="#714b35">
            <circle cx="150" cy="150" r="116" strokeWidth="9" opacity="0.13" />
            <circle cx="150" cy="150" r="121" strokeWidth="2.5" opacity="0.2" />
            <path
              d="M52 214 A116 116 0 0 0 262 180"
              strokeWidth="13"
              opacity="0.08"
            />
          </g>
        </svg>
        <div>
          <h2>Temukan pilihanmu.</h2>
          <p role="status">
            {total} pilihan
            {filtered
              ? " ditemukan"
              : ", dari kopi pertama hingga camilan terakhir"}
          </p>
        </div>
        <form
          role="search"
          className={s.search}
          onSubmit={(event) => event.preventDefault()}
        >
          <MagnifyingGlassIcon size={18} aria-hidden="true" />
          <label htmlFor="menu-search" className={s.srOnly}>
            Cari menu
          </label>
          <input
            ref={input}
            id="menu-search"
            type="search"
            placeholder="Cari kopi, matcha, camilan…"
            autoComplete="off"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {query && (
            <button
              type="button"
              aria-label="Hapus pencarian"
              onClick={() => {
                setQuery("");
                input.current?.focus();
              }}
            >
              <XIcon size={16} />
            </button>
          )}
        </form>
      </div>

      <CategoryBar sections={sections} counts={counts} />

      {sections.map((section) => {
        const hidden = !counts.get(section.id);
        if (section.kind === "tiles")
          return (
            <Fragment key={section.id}>
              <TileSectionView
                section={section}
                match={match}
                filtered={filtered}
                hidden={hidden}
              />
              {section.band && <Band hidden={filtered} />}
            </Fragment>
          );
        if (section.kind === "list")
          return (
            <ListSectionView
              key={section.id}
              section={section}
              match={match}
              hidden={hidden}
            />
          );
        return (
          <ExtrasSectionView
            key={section.id}
            section={section}
            match={match}
            hidden={hidden}
          />
        );
      })}

      {total === 0 && (
        <div className={cx(s.wrap, s.empty)}>
          <h2>Belum menemukan yang cocok.</h2>
          <p>Coba nama menu lain atau lihat kembali semua pilihan.</p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              input.current?.focus();
            }}
          >
            Tampilkan semua menu <ArrowRightIcon size={18} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Tautan ke sajian tertentu (`/menu#minuman-panas-hot-caramel-latte`) ikut
 * memilih sajian itu pada kartunya.
 */
function useServingFromHash() {
  useEffect(() => {
    const apply = () => {
      let id = "";
      try {
        id = decodeURIComponent(window.location.hash.slice(1));
      } catch {
        return;
      }
      const target = id ? document.getElementById(id) : null;
      const serving = target?.dataset.serving;
      const radio = serving
        ? target
            ?.closest("[data-menu-card]")
            ?.querySelector<HTMLInputElement>(
              `input[type="radio"][value="${serving}"]`,
            )
        : null;
      if (radio) radio.checked = true;
    };
    apply();
    window.addEventListener("hashchange", apply);
    return () => window.removeEventListener("hashchange", apply);
  }, []);
}

function CategoryBar({
  sections,
  counts,
}: {
  sections: MenuSection[];
  counts: Map<string, number>;
}) {
  const [active, setActive] = useState<string | null>(null);
  const bar = useRef<HTMLElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const ids = sections.map((section) => section.id).join(" ");

  // Kategori aktif mengikuti section yang melewati pita 20–30% layar.
  useEffect(() => {
    const spy = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          if (entry.isIntersecting) setActive(entry.target.id);
      },
      { rootMargin: "-20% 0px -70% 0px" },
    );
    for (const id of ids.split(" ")) {
      const target = document.getElementById(id);
      if (target) spy.observe(target);
    }
    return () => spy.disconnect();
  }, [ids]);

  // `data-stuck` menyalakan pita kertas di atas bar saat bar menempel.
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const top = parseFloat(getComputedStyle(el).top) || 0;
      const stuck = String(el.getBoundingClientRect().top <= top + 1);
      if (el.dataset.stuck !== stuck) el.dataset.stuck = stuck;
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);

  // Di layar sempit bar bisa digeser; kategori aktif selalu terlihat.
  useEffect(() => {
    const box = list.current;
    const link = active
      ? box?.querySelector<HTMLElement>(`[data-id="${active}"]`)
      : null;
    if (!box || !link || box.scrollWidth <= box.clientWidth) return;
    box.scrollTo({
      left: link.offsetLeft - 20,
      behavior: motionOK() ? "smooth" : "auto",
    });
  }, [active]);

  return (
    <nav
      ref={bar}
      className={s.catbar}
      aria-label="Kategori menu"
      hidden={[...counts.values()].every((count) => count === 0)}
    >
      <div className={s.wrap}>
        <div ref={list} className={s.cats}>
          {sections.map((section) => {
            const count = counts.get(section.id) ?? 0;
            return (
              <a
                key={section.id}
                href={`#${section.id}`}
                data-id={section.id}
                aria-current={active === section.id ? "true" : undefined}
                hidden={count === 0}
              >
                {section.label} <small>{count}</small>
              </a>
            );
          })}
        </div>
      </div>
    </nav>
  );
}

function SectionShell({
  section,
  hidden,
  zone = false,
  ring = false,
  side,
  children,
}: {
  section: MenuSection;
  hidden: boolean;
  zone?: boolean;
  ring?: boolean;
  side?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      id={section.id}
      className={cx(s.cat, zone && s.zone)}
      // Latar zona Kopi. Ganti ke "latte" untuk versi krem (lihat menu.module.css).
      data-tone={zone ? "espresso" : undefined}
      aria-labelledby={`h-${section.id}`}
      hidden={hidden}
    >
      {zone && <MenuWave edge="top" phase={0} />}
      {ring && <CoffeeRing />}
      <div className={s.wrap}>
        <div className={s.catHead}>
          <h2 id={`h-${section.id}`} className={s.fillword} data-menu-fill="">
            {section.label}
          </h2>
          <div className={s.catSide} data-menu-reveal="">
            <p>{section.description}</p>
            {side}
          </div>
        </div>
        {children}
      </div>
      {zone && <MenuWave edge="bottom" phase={WAVE_PHASE} />}
    </section>
  );
}

function CoffeeRing() {
  return (
    <svg className={s.ring} viewBox="0 0 300 300" aria-hidden="true">
      <g filter="url(#menu-ring-rough)" fill="none" stroke="#714b35">
        <circle cx="150" cy="150" r="112" strokeWidth="8" opacity="0.12" />
        <circle cx="150" cy="150" r="118" strokeWidth="2.5" opacity="0.18" />
      </g>
    </svg>
  );
}

function TileSectionView({
  section,
  match,
  filtered,
  hidden,
}: {
  section: TileSection;
  match: (search: string) => boolean;
  filtered: boolean;
  hidden: boolean;
}) {
  const list = useRef<HTMLUListElement>(null);
  const hasPairs = section.cards.some((card) => card.iced && card.hot);
  return (
    <SectionShell
      section={section}
      hidden={hidden}
      zone={section.zone}
      side={hasPairs && <ServeToggle label={section.label} list={list} />}
    >
      <ul ref={list} className={s.mosaic} data-filtered={filtered || undefined}>
        {section.cards.map((card) => (
          <DrinkTile key={card.key} card={card} hidden={!match(card.search)} />
        ))}
      </ul>
      {section.addOns.length > 0 && (
        <p className={s.addons} data-menu-reveal="" hidden={filtered}>
          Tambah ke kopimu
          {section.addOns.map((addOn) => (
            <span key={addOn.id}>
              {addOn.label}
              <b>{shortPrice(addOn.price)}</b>
            </span>
          ))}
          <a href="#tambahan">
            Semua tambahan <ArrowRightIcon size={16} aria-hidden="true" />
          </a>
        </p>
      )}
    </SectionShell>
  );
}

/** Pilih sajian untuk semua kartu di satu section, beruntun dari atas. */
function ServeToggle({
  label,
  list,
}: {
  label: string;
  list: RefObject<HTMLUListElement | null>;
}) {
  const [serving, setServing] = useState<Serving>("iced");
  const timers = useRef<number[]>([]);
  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((timer) => window.clearTimeout(timer));
  }, []);
  const apply = (next: Serving) => {
    setServing(next);
    timers.current.forEach((timer) => window.clearTimeout(timer));
    timers.current.length = 0;
    const radios = Array.from(
      list.current?.querySelectorAll<HTMLInputElement>(
        `[data-menu-card]:not([hidden]) input[type="radio"][value="${next}"]`,
      ) ?? [],
    );
    const step = motionOK() ? STAGGER_MS : 0;
    radios.forEach((radio, index) => {
      if (!step) radio.checked = true;
      else
        timers.current.push(
          window.setTimeout(() => {
            radio.checked = true;
          }, index * step),
        );
    });
  };
  return (
    <div className={s.serve}>
      <span>Tampilkan sajian</span>
      <div
        className={s.seg}
        role="group"
        aria-label={`Sajian untuk semua ${label}`}
      >
        <button
          type="button"
          aria-pressed={serving === "iced"}
          onClick={() => apply("iced")}
        >
          Dingin
        </button>
        <button
          type="button"
          aria-pressed={serving === "hot"}
          onClick={() => apply("hot")}
        >
          Hangat
        </button>
      </div>
    </div>
  );
}

function DrinkTile({ card, hidden }: { card: DrinkCard; hidden: boolean }) {
  const first = soleItem(card);
  const { big } = card;
  const cup = big?.cup;
  const both = card.iced && card.hot;
  // Jangkar sajian hangat: tautan ke id item hangat tetap mengarah ke kartu ini.
  const hotAnchor = both && (
    <span
      id={card.hot?.id}
      className={s.anchor}
      data-menu-item={card.hot?.id}
      data-serving="hot"
    />
  );

  if (big)
    return (
      <li
        id={first.id}
        className={cx(
          s.tile,
          s.big,
          big.side === "right" && s.right,
          cup && s.hasCup,
        )}
        data-menu-card={card.key}
        data-menu-item={first.id}
        data-serving={card.iced ? "iced" : "hot"}
        data-menu-big=""
        data-menu-reveal=""
        data-menu-par=""
        hidden={hidden}
      >
        {hotAnchor}
        <div className={s.bigHead}>
          <h3>{card.name}</h3>
          <Descriptions card={card} />
        </div>
        <div className={s.media} data-menu-media="">
          {cup ? (
            <>
              <Image
                className={s.cup}
                src={cup.src}
                width={cup.width}
                height={cup.height}
                alt={`Ilustrasi penyajian ${first.name}`}
                sizes="(min-width: 900px) 330px, 280px"
              />
              {card.hot && (
                <div className={s.frame}>
                  <div className={s.lay}>
                    <div className={s.sq}>
                      <Photo item={card.hot} sizes={BIG} />
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className={s.frame}>
              <Layers card={card} sizes={BIG} />
            </div>
          )}
        </div>
        <div className={s.bigFoot}>
          <CardPrice card={card} />
          <ServingPicker card={card} />
        </div>
      </li>
    );

  return (
    <li
      id={first.id}
      className={s.tile}
      data-menu-card={card.key}
      data-menu-item={first.id}
      data-serving={card.iced ? "iced" : "hot"}
      data-menu-reveal=""
      data-menu-par=""
      hidden={hidden}
    >
      {hotAnchor}
      <div className={s.ph}>
        <Layers card={card} sizes={TILE} />
        {card.signature && <span className={s.badge}>Signature</span>}
        <ServingPicker card={card} />
      </div>
      <div className={s.meta}>
        <h3>{card.name}</h3>
        <CardPrice card={card} />
      </div>
      <Descriptions card={card} />
    </li>
  );
}

function Photo({ item, sizes }: { item: MenuItem; sizes: Sizes }) {
  return item.photo ? (
    <MenuPhotoImage
      photo={item.photo}
      alt={`Ilustrasi penyajian ${item.name}`}
      atlasSizes={sizes.atlas}
      singleSizes={sizes.single}
    />
  ) : null;
}

/** Foto kartu. Kartu dua sajian punya dua lapis; lapis hangat menyapu masuk. */
function Layers({ card, sizes }: { card: DrinkCard; sizes: Sizes }) {
  if (card.iced && card.hot)
    return (
      <>
        <div className={cx(s.lay, s.layIced)}>
          <div className={s.sq}>
            <Photo item={card.iced} sizes={sizes} />
          </div>
        </div>
        <div className={cx(s.lay, s.layHot)}>
          <div className={s.sq}>
            <Photo item={card.hot} sizes={sizes} />
          </div>
        </div>
      </>
    );
  return (
    <div className={s.lay}>
      <div className={s.sq}>
        <Photo item={soleItem(card)} sizes={sizes} />
      </div>
    </div>
  );
}

/**
 * Pemilih Iced/Hot memakai radio asli; tampilan kartu berganti lewat CSS
 * `:has(:checked)`, jadi tetap bekerja sebelum atau tanpa JavaScript.
 */
function ServingPicker({ card }: { card: DrinkCard }) {
  if (!(card.iced && card.hot))
    return (
      <span className={s.temp}>
        <span className={s.optText}>{card.iced ? "Iced" : "Hot"}</span>
      </span>
    );
  const name = `sajian-${card.key}`;
  return (
    <div
      className={s.temp}
      role="radiogroup"
      aria-label={`Sajian ${card.name}`}
    >
      <label className={s.opt}>
        <input
          className={s.optInput}
          type="radio"
          name={name}
          value="iced"
          defaultChecked
        />
        <span className={s.optText}>Iced</span>
      </label>
      <label className={s.opt}>
        <input
          className={cx(s.optInput, s.optHot)}
          type="radio"
          name={name}
          value="hot"
        />
        <span className={s.optText}>Hot</span>
      </label>
    </div>
  );
}

function CardPrice({ card }: { card: DrinkCard }) {
  if (!(card.iced && card.hot)) return <ItemPrice item={soleItem(card)} />;
  return (
    <span className={s.price}>
      <span className={s.pIced} aria-hidden="true">
        {menuPrice(card.iced)}
      </span>
      <span className={s.pHot} aria-hidden="true">
        {menuPrice(card.hot)}
      </span>
      <span className={s.srOnly}>
        Iced {spokenPrice(card.iced)}, Hot {spokenPrice(card.hot)}
      </span>
    </span>
  );
}

function ItemPrice({ item }: { item: MenuItem }) {
  return (
    <span className={s.price}>
      <span aria-hidden="true">{menuPrice(item)}</span>
      <span className={s.srOnly}>{spokenPrice(item)}</span>
    </span>
  );
}

function Descriptions({ card }: { card: DrinkCard }) {
  if (card.iced && card.hot)
    return (
      <div className={s.descs}>
        <p className={s.dIced}>{card.iced.description}</p>
        <p className={s.dHot}>{card.hot.description}</p>
      </div>
    );
  const { description } = soleItem(card);
  return description ? (
    <div className={s.descs}>
      <p>{description}</p>
    </div>
  ) : null;
}

function Band({ hidden }: { hidden: boolean }) {
  return (
    <aside
      className={s.band}
      aria-label="Dari bar kopi kami"
      data-menu-par=""
      hidden={hidden}
    >
      <div className={s.bandImg}>
        <Image
          src="/images/tentang-kopi-gallery/bar-kopi.jpeg"
          unoptimized
          alt="Mesin espresso dan penggiling kopi di bar Tentang Kopi"
          fill
          sizes="100vw"
        />
      </div>
      <div className={s.bandShade} />
      <div className={s.bandCopy}>
        <div className={s.wrap}>
          <p className={s.eyebrow}>Di balik secangkir kopi</p>
          <h2>
            Mulai dari bar.
            <br />
            <em>Sampai ke ceritamu.</em>
          </h2>
        </div>
      </div>
    </aside>
  );
}

/** Daftar editorial; di layar lebar foto pratinjau mengikuti baris yang disorot. */
function ListSectionView({
  section,
  match,
  hidden,
}: {
  section: ListSection;
  match: (search: string) => boolean;
  hidden: boolean;
}) {
  const [active, setActive] = useState(0);
  const visible = section.items.map((entry) => match(entry.search));
  const shown = visible[active] ? active : Math.max(0, visible.indexOf(true));
  return (
    <SectionShell section={section} hidden={hidden} ring={section.ring}>
      <div className={cx(s.listGrid, section.flip && s.flip)}>
        <ul className={s.rows}>
          {section.items.map(({ item }, index) => (
            <li
              key={item.id}
              id={item.id}
              className={s.row}
              data-menu-card={item.id}
              data-menu-item={item.id}
              data-menu-reveal=""
              data-active={index === shown}
              hidden={!visible[index]}
              onMouseEnter={() => setActive(index)}
            >
              <div className={s.thumb}>
                {item.photo && (
                  <MenuPhotoImage
                    photo={item.photo}
                    alt=""
                    atlasSizes={THUMB.atlas}
                    singleSizes={THUMB.single}
                  />
                )}
              </div>
              <div>
                <h3>{item.name}</h3>
                {item.description && <p>{item.description}</p>}
              </div>
              <ItemPrice item={item} />
            </li>
          ))}
        </ul>
        <figure className={s.preview} aria-hidden="true">
          <div className={s.previewPh}>
            {section.items.map(({ item }, index) =>
              item.photo ? (
                <div
                  key={item.id}
                  className={s.previewImg}
                  data-on={index === shown}
                >
                  <MenuPhotoImage
                    photo={item.photo}
                    alt=""
                    atlasSizes={PREVIEW.atlas}
                    singleSizes={PREVIEW.single}
                  />
                </div>
              ) : null,
            )}
          </div>
          <figcaption>{section.items[shown]?.item.name}</figcaption>
        </figure>
      </div>
    </SectionShell>
  );
}

function ExtrasSectionView({
  section,
  match,
  hidden,
}: {
  section: ExtrasSection;
  match: (search: string) => boolean;
  hidden: boolean;
}) {
  return (
    <SectionShell section={section} hidden={hidden}>
      <ul className={s.extras}>
        {section.items.map(({ item, search }) => (
          <li
            key={item.id}
            id={item.id}
            data-menu-card={item.id}
            data-menu-item={item.id}
            data-menu-reveal=""
            hidden={!match(search)}
          >
            <span>{item.name}</span>
            <ItemPrice item={item} />
          </li>
        ))}
      </ul>
    </SectionShell>
  );
}
