import type { Metadata } from "next";
import { Visit } from "@/components/Shared";
export const metadata: Metadata = { title: "Lokasi & Kontak" };
export default function ContactPage() {
  return (
    <main id="main" className="inner-page">
      <div className="container">
        <header className="page-intro">
          <span className="eyebrow">Tangerang Selatan</span>
          <h1>
            Ada tempat
            <br />
            untuk ceritamu.
          </h1>
          <p>
            Temukan kami di Ruko Allerton Lane. Sampai bertemu di Tentang Kopi.
          </p>
        </header>
      </div>
      <Visit full />
    </main>
  );
}
