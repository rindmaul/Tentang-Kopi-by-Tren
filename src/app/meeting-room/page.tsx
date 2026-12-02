import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  ArmchairIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  CoffeeIcon,
  ForkKnifeIcon,
  PresentationChartIcon,
  WifiHighIcon,
} from "@phosphor-icons/react/dist/ssr";
import { getSite } from "@/content/site";
import { ContentNotice } from "@/components/ContentNotice";
import { MinimumSpendNote } from "@/components/MinimumSpendNote";
import s from "./meeting-room.module.css";

export const metadata: Metadata = { title: "Meeting Room TREN" };

const benefits = [
  {
    label: "5 minuman pilihan dari menu",
    Icon: CoffeeIcon,
  },
  {
    label: "3 paket platter pilihan",
    Icon: ForkKnifeIcon,
  },
  {
    label: "TV, sound system, dan mic untuk presentasi",
    Icon: PresentationChartIcon,
  },
  {
    label: "Wi-Fi dan karaoke",
    Icon: WifiHighIcon,
  },
  {
    label: "Meja sesuai kebutuhan hingga ±25 kursi",
    Icon: ArmchairIcon,
  },
];

const spaces = [
  {
    name: "Ruang indoor",
    copy: "Area utama untuk rapat, presentasi, gathering, dan acara yang membutuhkan kenyamanan di dalam ruangan.",
    image: "/images/meeting-room-latter-u.jpeg",
    alt: "Ruang indoor Meeting Room TREN dengan meja flip, kursi kayu, dan layar presentasi",
    // Foto potret: turun sedikit framing agar plafon tidak ikut terpotong
    position: "50% 62%",
  },
  {
    name: "Ruang outdoor",
    copy: "Area terbuka untuk rehat sejenak, berbincang santai, atau melengkapi rangkaian acaramu.",
    image: "/images/meeting-room-outdoor.jpeg",
    alt: "Area outdoor yang termasuk dalam Meeting Room TREN",
    position: "center 50%",
  },
];

export default async function MeetingRoomPage() {
  const siteResult = await getSite();
  const site = siteResult.data;
  const contactHref = site?.whatsapp ?? site?.instagram;
  const contactLabel = site?.whatsapp
    ? "Tanya ketersediaan via WhatsApp"
    : "Tanya ketersediaan via Instagram";

  return (
    <main id="main" className={s.page}>
      <section className={s.hero} aria-labelledby="meeting-room-title">
        <Image
          src="/images/meeting-room-brand-wall.jpeg"
          alt="Deretan kursi kosong di ruang meeting TREN"
          fill
          preload
          sizes="100vw"
          className={s.heroImage}
        />
        <div className={s.heroShade} />
        <div className={`container ${s.heroContent}`}>
          <Link href="/#meeting-room" className={s.backLink}>
            <ArrowLeftIcon size={14} weight="bold" aria-hidden="true" />
            Kembali
          </Link>
          <p>MEETING ROOM TREN</p>
          <h1 id="meeting-room-title">
            Satu ruang
            <br />
            Banyak kemungkinan
          </h1>
          <div className={s.heroActions}>
            <Link className={s.heroButton} href="/meeting-room/reservasi">
              Reservasi sekarang
              <ArrowRightIcon size={18} aria-hidden="true" />
            </Link>
            {contactHref && (
              <a className={s.heroSecondary} href={contactHref}>
                {contactLabel}
                <ArrowUpRightIcon size={18} aria-hidden="true" />
              </a>
            )}
          </div>
        </div>
      </section>
      {!site && (
        <div className="container">
          <ContentNotice>{siteResult.error}</ContentNotice>
        </div>
      )}

      <section
        className={`container ${s.package}`}
        aria-labelledby="package-title"
      >
        <div className={s.packageIntro}>
          <p>PAKET MEETING ROOM</p>
          <h2 id="package-title">Ruang yang siap menemani agendamu</h2>
          <span>Harga belum termasuk tambahan makanan dan minuman.</span>
        </div>
        <div className={s.packageAside}>
          <div className={s.priceCard}>
            <span>Mulai dari</span>
            <strong>Rp500.000</strong>
            <small>untuk 2 jam penggunaan</small>
            <figure className={s.pricePhoto}>
              <Image
                src="/images/meeting-room-platter.jpeg"
                alt="Platter camilan yang termasuk dalam paket meeting room"
                width={640}
                height={480}
                sizes="(max-width: 767px) 100vw, 320px"
              />
              <figcaption>Setiap piring platter berisi 4 camilan.</figcaption>
            </figure>
            <Link href="/meeting-room/reservasi">
              Reservasi &amp; bayar via QRIS
            </Link>
          </div>
          <MinimumSpendNote />
        </div>
      </section>

      <section
        className={`container ${s.benefits}`}
        aria-labelledby="benefit-title"
      >
        <header>
          <p>SUDAH TERMASUK</p>
          <h2 id="benefit-title">Datang, bertemu, dan mulai berdiskusi</h2>
        </header>
        <ul className={s.benefitList}>
          {benefits.map((benefit) => (
            <li key={benefit.label}>
              <span>{benefit.label}</span>
              <benefit.Icon size={27} weight="regular" aria-hidden="true" />
            </li>
          ))}
        </ul>
      </section>

      <section
        className={`container ${s.spaces}`}
        aria-labelledby="spaces-title"
      >
        <header>
          <p>AREA YANG TERMASUK</p>
          <h2 id="spaces-title">Indoor dan outdoor</h2>
        </header>
        <div className={s.spaceGrid}>
          {spaces.map((space) => (
            <article key={space.name} className={s.spaceCard}>
              <div className={s.spaceImage}>
                <Image
                  src={space.image}
                  alt={space.alt}
                  fill
                  sizes="(max-width: 767px) 100vw, 50vw"
                  style={{ objectPosition: space.position }}
                />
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
          <span>
            Hubungi admin untuk mengecek ketersediaan dan kebutuhan acara.
          </span>
          {contactHref && (
            <a href={contactHref}>
              {contactLabel}
              <ArrowUpRightIcon size={18} aria-hidden="true" />
            </a>
          )}
        </div>
      </section>
    </main>
  );
}
