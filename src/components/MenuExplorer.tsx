"use client";

import { useState } from "react";
import Image from "next/image";
import {
  MagnifyingGlassIcon,
  XIcon,
  ArrowRightIcon,
} from "@phosphor-icons/react";
import { menuPrice, rupiah } from "@/content/format";
import type { MenuCategory } from "@/content/types";
import { MenuPhoto } from "./MenuPhoto";
import s from "@/app/menu/menu.module.css";

export function MenuExplorer({ categories }: { categories: MenuCategory[] }) {
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState("semua");
  const normalizedQuery = query.trim().toLocaleLowerCase("id");
  const filtered = categories
    .filter((category) => categoryId === "semua" || category.id === categoryId)
    .map((category) => ({
      ...category,
      items: category.items.filter((item) =>
        `${item.name} ${item.tags.join(" ")}`
          .toLocaleLowerCase("id")
          .includes(normalizedQuery),
      ),
    }))
    .filter((category) => category.items.length > 0);
  const count = filtered.reduce(
    (total, category) => total + category.items.length,
    0,
  );
  const isFiltered = categoryId !== "semua" || !!normalizedQuery;
  const reset = () => {
    setQuery("");
    setCategoryId("semua");
  };

  return (
    <div id="pilihan-menu" className={s.explorer}>
      <div className={s.tools}>
        <div className={s.toolsHeading}>
          <h2>Temukan pilihanmu.</h2>
          <p>Dari kopi pertama hingga camilan terakhir.</p>
        </div>
        <form
          role="search"
          className={s.search}
          onSubmit={(event) => event.preventDefault()}
        >
          <MagnifyingGlassIcon size={20} aria-hidden="true" />
          <label htmlFor="menu-search" className={s.srOnly}>
            Cari menu
          </label>
          <input
            id="menu-search"
            type="search"
            placeholder="Cari kopi, matcha, camilan…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {query && (
            <button
              type="button"
              aria-label="Hapus pencarian"
              onClick={() => setQuery("")}
            >
              <XIcon size={18} />
            </button>
          )}
        </form>
      </div>
      <div className={s.filterBar}>
        <div
          className={s.filters}
          role="group"
          aria-label="Filter kategori menu"
        >
          {[{ id: "semua", label: "Semua" }, ...categories].map((category) => (
            <button
              key={category.id}
              type="button"
              aria-pressed={categoryId === category.id}
              onClick={() => setCategoryId(category.id)}
            >
              {category.label}
            </button>
          ))}
        </div>
        <p className={s.resultCount} role="status" aria-live="polite">
          {count} pilihan
        </p>
      </div>
      <div className={s.sections}>
        {filtered.map((category) => (
          <div key={category.id}>
            <section
              id={category.id}
              className={s.category}
              aria-labelledby={`heading-${category.id}`}
            >
              <header className={s.categoryHeading}>
                <h2 id={`heading-${category.id}`}>
                  <span>
                    {String(
                      categories.findIndex(
                        (entry) => entry.id === category.id,
                      ) + 1,
                    ).padStart(2, "0")}{" "}
                    /
                  </span>{" "}
                  {category.label}
                </h2>
                <p>{category.description}</p>
              </header>
              <ul className={category.id === "tambahan" ? s.extras : s.grid}>
                {category.items.map((item) => (
                  <li
                    key={item.id}
                    id={item.id}
                    className={item.photo ? s.card : s.extra}
                    data-menu-item={item.id}
                  >
                    {item.photo && (
                      <MenuPhoto photo={item.photo} name={item.name} />
                    )}
                    <div className={s.cardCopy}>
                      <div className={s.cardTitle}>
                        <h3>{item.name}</h3>
                        <span
                          className={s.price}
                          aria-label={`${rupiah(item.price)}${item.maxPrice ? ` sampai ${rupiah(item.maxPrice)}` : ""}`}
                        >
                          {menuPrice(item)}
                        </span>
                      </div>
                      {item.description && <p>{item.description}</p>}
                      {item.photo && (
                        <div className={s.tags}>
                          {item.tags.map((tag) => (
                            <span key={tag}>{tag}</span>
                          ))}
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
            {!isFiltered && category.id === "minuman-panas" && (
              <aside className={s.editorial} aria-label="Dari bar kopi kami">
                <div className={s.machinePhoto}>
                  <Image
                    src="/images/tentang-kopi-gallery/bar-kopi.jpeg"
                    unoptimized
                    alt="Mesin espresso dan penggiling kopi di bar Tentang Kopi"
                    fill
                    sizes="(max-width: 767px) 100vw, 60vw"
                  />
                </div>
                <div className={s.editorialCopy}>
                  <span className={s.smallLabel}>DI BALIK SECANGKIR KOPI</span>
                  <h2>
                    Mulai dari bar.
                    <br />
                    <em>Sampai ke ceritamu.</em>
                  </h2>
                  <p>
                    Ada waktu untuk kopi yang kuat, ada waktu untuk sesuatu yang
                    manis. Nikmati pilihanmu, di sudut favoritmu.
                  </p>
                  <a href="/galeri-kopi">
                    Jelajahi kedai{" "}
                    <ArrowRightIcon size={18} aria-hidden="true" />
                  </a>
                </div>
              </aside>
            )}
            {!isFiltered && category.id === "makanan" && (
              <aside className={s.lifestyle}>
                <div>
                  <Image
                    src="/images/tentang-kopi-gallery/ruang-bertemu.jpeg"
                    alt="Meja bundar dan kursi rotan di sudut kedai Tentang Kopi"
                    fill
                    sizes="(max-width: 767px) 100vw, 35vw"
                  />
                </div>
                <p>
                  Satu meja.
                  <br />
                  <em>Banyak cerita.</em>
                  <span>Pesan sesuatu untuk menemani obrolan.</span>
                </p>
              </aside>
            )}
          </div>
        ))}
        {count === 0 && (
          <div className={s.empty}>
            <h2>Belum menemukan yang cocok.</h2>
            <p>Coba nama menu lain atau lihat kembali semua pilihan.</p>
            <button type="button" onClick={reset}>
              Tampilkan semua menu{" "}
              <ArrowRightIcon size={18} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
