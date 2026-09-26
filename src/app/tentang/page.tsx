import type { Metadata } from "next";
import Image from "next/image";
import { ArrowLink } from "@/components/Shared";
export const metadata: Metadata = { title: "Tentang Kami" };
export default function AboutPage() {
  return (
    <main id="main" className="inner-page">
      <div className="container">
        <header className="page-intro">
          <span className="eyebrow">Tentang Kopi by TREN</span>
          <h1>
            Tentang kopi.
            <br />
            Tentang koneksi.
          </h1>
          <p>
            Ruang untuk bertemu, berbagi cerita, dan menemukan hal baru bersama.
          </p>
        </header>
        <div className="about-grid">
          <div className="concept-frame">
            <Image
              src="/images/coffee-sky-v3.png"
              fill
              sizes="(max-width: 700px) 90vw, 55vw"
              alt="Ilustrasi konseptual dunia kopi, bukan gambaran outlet"
            />
          </div>
          <div className="about-copy">
            <h2>
              Bagian dari
              <br />
              cerita yang lebih besar.
            </h2>
            <p>
              Tentang Kopi by TREN adalah bagian dari ekosistem TREN, perusahaan
              teknologi dan konektivitas dengan solusi seperti TREN Mobile dan
              TREN Home.
            </p>
            <p>
              Di Tangerang Selatan, Tentang Kopi menjadi ruang untuk menikmati
              kopi, meeting, berkumpul, berdiskusi, dan berkolaborasi bersama
              pelanggan, mitra bisnis, serta komunitas.
            </p>
            <ArrowLink href="/kontak">Lihat Lokasi</ArrowLink>
          </div>
        </div>
      </div>
    </main>
  );
}
