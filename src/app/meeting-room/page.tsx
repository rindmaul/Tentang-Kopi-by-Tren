import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  CheckIcon,
} from "@phosphor-icons/react/dist/ssr";
import { site } from "@/content/site";
import s from "./meeting-room.module.css";

export const metadata: Metadata = { title: "Meeting Room TREN" };

const benefits = [
  "5 minuman pilihan dari menu",
  "3 paket platter pilihan",
  "TV, sound system, dan mic untuk presentasi",
  "Wi-Fi dan karaoke",
  "Meja sesuai kebutuhan hingga ±25 kursi",
];

const spaces = [
  {
    name: "Ruang indoor",
    copy: "Pilihan utama untuk rapat, presentasi, gathering, dan acara yang membutuhkan kenyamanan di dalam ruangan.",
    image: "/images/interior.png",
    alt: "Area indoor untuk pertemuan dengan kursi dan layar presentasi",
  },
  {
    name: "Ruang outdoor",
    copy: "Area terbuka untuk pertemuan santai, arisan, atau sesi kecil dengan suasana yang lebih lepas.",
    image: "/images/outlet.png",
    alt: "Placeholder area outdoor Meeting Room TREN",
  },
];

export default function MeetingRoomPage() {
  const contactHref = site.whatsapp ?? site.instagram;
  const contactLabel = site.whatsapp
    ? "Tanya ketersediaan via WhatsApp"
    : "Tanya ketersediaan via Instagram";

  return (
    <main id="main" className={s.page}>
      <section className={s.hero} aria-labelledby="meeting-room-title">
        <Image
          src="/images/interior.png"
          alt="Ruang meeting TREN dengan area duduk dan fasilitas presentasi"
          fill
          preload
          sizes="100vw"
          className={s.heroImage}
        />
        <div className={s.heroShade} />
        <div className={`container ${s.heroContent}`}>
          <p>MEETING ROOM TREN</p>
          <h1 id="meeting-room-title">
            Satu ruang.
            <br />
            Banyak kemungkinan.
          </h1>
          <div className={s.heroActions}>
            <Link className={s.heroButton} href="/meeting-room/reservasi">
              Reservasi sekarang
              <ArrowRightIcon size={18} aria-hidden="true" />
            </Link>
            <a className={s.heroSecondary} href={contactHref}>
              {contactLabel}
              <ArrowUpRightIcon size={18} aria-hidden="true" />
            </a>
          </div>
        </div>
      </section>

      <section className={`container ${s.package}`} aria-labelledby="package-title">
        <div className={s.packageIntro}>
          <p>PAKET MEETING ROOM</p>
          <h2 id="package-title">Ruang yang siap menemani agendamu.</h2>
          <span>Harga belum termasuk tambahan makanan dan minuman.</span>
        </div>
        <div className={s.priceCard}>
          <span>Mulai dari</span>
          <strong>Rp500.000</strong>
          <small>untuk 3 jam penggunaan</small>
          <Link href="/meeting-room/reservasi">Reservasi & bayar via QRIS</Link>
        </div>
      </section>

      <section className={`container ${s.benefits}`} aria-labelledby="benefit-title">
        <header>
          <p>SUDAH TERMASUK</p>
          <h2 id="benefit-title">Datang, bertemu, dan mulai berdiskusi.</h2>
        </header>
        <ul>
          {benefits.map((benefit) => (
            <li key={benefit}>
              <CheckIcon size={19} aria-hidden="true" />
              {benefit}
            </li>
          ))}
        </ul>
      </section>

      <section className={`container ${s.spaces}`} aria-labelledby="spaces-title">
        <header>
          <p>PILIH RUANGMU</p>
          <h2 id="spaces-title">Indoor atau outdoor.</h2>
        </header>
        <div className={s.spaceGrid}>
          {spaces.map((space) => (
            <article key={space.name} className={s.spaceCard}>
              <div className={s.spaceImage}>
                <Image src={space.image} alt={space.alt} fill sizes="(max-width: 767px) 100vw, 50vw" />
              </div>
              <h3>{space.name}</h3>
              <p>{space.copy}</p>
            </article>
          ))}
        </div>
      </section>

      <section className={s.closing}>
        <div className="container">
          <p>RENCANAKAN PERTEMUANMU</p>
          <h2>Butuh tanggal atau setup khusus?</h2>
          <span>Hubungi admin untuk mengecek ketersediaan dan kebutuhan acara.</span>
          <a href={contactHref}>
            {contactLabel}
            <ArrowUpRightIcon size={18} aria-hidden="true" />
          </a>
        </div>
      </section>
    </main>
  );
}
