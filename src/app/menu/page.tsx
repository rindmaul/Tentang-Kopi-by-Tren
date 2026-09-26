import type { Metadata } from "next";
import { categories, rupiah } from "@/content/site";
import { ArrowLink } from "@/components/Shared";
export const metadata: Metadata = { title: "Menu" };
export default function MenuPage() {
  return (
    <main id="main" className="inner-page">
      <div className="container">
        <header className="page-intro">
          <span className="eyebrow">Tentang Kopi by TREN</span>
          <h1>
            Untuk setiap
            <br />
            selera dan cerita.
          </h1>
          <p>
            Pilihan kopi, minuman, makanan, dan camilan untuk menemani
            kunjunganmu.
          </p>
        </header>
        <nav className="category-nav" aria-label="Kategori menu">
          {categories.map((c) => (
            <a href={`#${c.id}`} key={c.id}>
              {c.label}
            </a>
          ))}
        </nav>
        <div className="menu-categories">
          {categories.map((c) => (
            <section
              id={c.id}
              aria-labelledby={`heading-${c.id}`}
              key={c.id}
              className="menu-category"
            >
              <h2 id={`heading-${c.id}`}>{c.label}</h2>
              <ul className="menu-grid">
                {c.items.map((item) => (
                  <li key={item.id} id={item.id}>
                    <span>{item.name}</span>
                    <span className="menu-price">
                      {rupiah(item.price)}
                      {item.maxPrice ? `–${rupiah(item.maxPrice)}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <div className="page-closing">
          <p>Sudah menemukan pilihanmu?</p>
          <ArrowLink href="/kontak">Lihat Lokasi</ArrowLink>
        </div>
      </div>
    </main>
  );
}
