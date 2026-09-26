import Image from "next/image";
import Link from "next/link";
import { ArrowUpRightIcon } from "@phosphor-icons/react/dist/ssr";
import { ArrowLink, Visit } from "@/components/Shared";
import { WorldStage } from "@/components/WorldStage";
import { CoffeeExperience } from "@/components/CoffeeExperience";
import { featured, rupiah, site } from "@/content/site";

export default function Home() {
  return (
    <main id="main" className="world-home">
      <WorldStage
        backdrop={
          <Image
            src="/images/coffee-sky-v3.png"
            alt=""
            fill
            preload
            sizes="100vw"
            className="world-image"
          />
        }
      >
        <div className="world-scrim" />
        <div className="world-title">
          <h1 id="hero-title">
            Tentang Kopi<span>by TREN / coffee & connection</span>
          </h1>
        </div>
        <div className="sky-coordinate" aria-hidden="true">
          01 / COFFEE IN GOOD COMPANY
        </div>
        <div className="world-invitation">
          <div className="hero-actions">
            <Link href="/menu" className="button button-primary">
              Lihat Menu
              <ArrowUpRightIcon size={18} aria-hidden="true" />
            </Link>
            <Link href="/kontak" className="button button-secondary">
              Lihat Lokasi
              <ArrowUpRightIcon size={18} aria-hidden="true" />
            </Link>
          </div>
          <div className="sky-note">
            <span className="sky-label">TANGERANG SELATAN — INDONESIA</span>
            <p>
              Secangkir kopi.
              <br className="mobile-break" /> Banyak kemungkinan.
            </p>
            <span className="sky-label">KOPI / PERTEMUAN / PERCAKAPAN</span>
          </div>
        </div>
        <div id="hero-end" className="hero-end" aria-hidden="true" />
      </WorldStage>
      <section
        className="world-manifesto section-pad"
        aria-labelledby="connection-title"
      >
        <div className="container">
          <p className="eyebrow">01 / Kopi mempertemukan kita</p>
          <h2 id="connection-title">
            Berawal dari kopi.
            <br />
            <span>Berlanjut jadi koneksi.</span>
          </h2>
          <p className="manifesto-copy">
            Obrolan kecil, ide besar, atau sekadar waktu untuk diri sendiri.
            Selalu ada cerita yang bisa dimulai di Tentang Kopi.
          </p>
        </div>
      </section>
      <section
        className="world-connection section-pad"
        aria-labelledby="tren-title"
      >
        <div className="container world-connection-grid">
          <div>
            <Image
              src="/images/logo-tren.png"
              width={160}
              height={57}
              alt="TREN"
              className="connection-logo"
            />
            <h2 id="tren-title">
              Teknologi mendekatkan.
              <br />
              <span>Kopi mempertemukan.</span>
            </h2>
            <p>
              TREN menghubungkan keseharian melalui teknologi. Tentang Kopi
              menghadirkan ruang untuk bertemu, berdiskusi, dan berkolaborasi.
            </p>
            <div className="connection-services">
              <span>TREN Mobile</span>
              <span>TREN Home</span>
            </div>
            <a className="text-link" href={site.tren}>
              Kenali TREN
              <ArrowUpRightIcon size={20} aria-hidden="true" />
            </a>
          </div>
          <CoffeeExperience />
        </div>
      </section>
      <section
        className="world-story section-pad"
        aria-labelledby="story-title"
      >
        <div className="container">
          <div className="world-story-content">
            <h2 id="story-title">
              Satu tempat.
              <br />
              Banyak cerita.
            </h2>
            <p>
              Untuk percakapan yang mengalir, pertemuan yang berarti, dan ide
              yang tumbuh bersama.
            </p>
            <ArrowLink href="/tentang">Tentang Kami</ArrowLink>
          </div>
          <div className="story-wordline" aria-hidden="true">
            <span>bertemu</span>
            <span>bercerita</span>
            <span>terhubung</span>
          </div>
        </div>
      </section>
      <section
        className="featured-section world-menu section-pad"
        aria-labelledby="featured-title"
      >
        <div className="container">
          <div className="featured-heading">
            <span className="eyebrow">Pilihan Tentang Kopi</span>
            <h2 id="featured-title">
              Cerita yang enak
              <br />
              dimulai dari sini.
            </h2>
          </div>
          <div className="featured-list">
            {featured.map((item, index) => (
              <Link
                href={`/menu#${index === 0 ? "kopi-dingin" : index === 1 ? "makanan" : "non-kopi"}`}
                className="featured-item"
                key={item.id}
              >
                <span className="featured-category">
                  {index === 0
                    ? "Kopi Dingin"
                    : index === 1
                      ? "Makanan"
                      : "Non-Kopi"}
                </span>
                <h3>{item.name}</h3>
                <span className="featured-price">{rupiah(item.price)}</span>
                <ArrowUpRightIcon size={27} aria-hidden="true" />
              </Link>
            ))}
          </div>
          <ArrowLink href="/menu">Lihat Menu</ArrowLink>
        </div>
      </section>
      <Visit />
    </main>
  );
}
