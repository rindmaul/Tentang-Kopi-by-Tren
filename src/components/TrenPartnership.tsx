"use client";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRightIcon } from "@phosphor-icons/react";
import { site } from "@/content/site";
import { MeetingRoomTeaser } from "@/components/MeetingRoomTeaser";
import s from "../app/tren-chapter.module.css";
const benefits = [
  ["Potensi pendapatan", "Berkembang sesuai aktivitas dan ketentuan program."],
  ["Pembayaran cepat", "Informasi komisi dan jadwal pembayaran yang jelas."],
  ["Reward & bonus", "Apresiasi sesuai pencapaian dan program yang berlaku."],
  ["Komunitas bisnis", "Bertemu, belajar, dan saling mendukung."],
  ["Waktu fleksibel", "Atur aktivitas bisnis sesuai keseharianmu."],
  ["Sistem & dukungan", "Materi, pelatihan, dan pendampingan untuk bertumbuh."],
];
// Ganti `image`, `branch`, dan `city` saat foto cabang TREN sudah siap.
const branchGallery = [
  {
    image: "/images/outlet.png",
    alt: "Placeholder foto eksterior kantor cabang TREN",
    featured: true,
  },
  {
    image: "/images/interior.png",
    alt: "Placeholder foto suasana kantor cabang TREN",
  },
  {
    image: "/images/counter.png",
    alt: "Placeholder foto aktivitas kantor cabang TREN",
  },
];
export function TrenPartnership() {
  return (
    <section
      id="kemitraan"
      className={s.partnership}
      aria-labelledby="partnership-title"
    >
      <p className={s.label}>GROW WITH TREN</p>
      <h2 id="partnership-title">
        Bangun peluang
        <br />
        bersama TREN.
      </h2>
      <p className={s.lede}>
        Lebih dari pengguna produk. Jadilah bagian dari ekosistem bisnis yang
        membuka ruang untuk belajar, terhubung, dan tumbuh bersama.
      </p>
      <div className={s.benefits}>
        {benefits.map(([title, copy]) => (
          <div key={title}>
            <h3>{title}</h3>
            <p>{copy}</p>
          </div>
        ))}
      </div>
      <section className={s.gallery} aria-labelledby="branch-gallery-title">
        <div className={s.galleryHeading}>
          <div>
            <p className={s.label}>TREN DI BERBAGAI KOTA</p>
            <h3 id="branch-gallery-title">Ruang untuk tumbuh bersama.</h3>
          </div>
          <Link className={s.galleryLink} href="/galeri">
            Lihat galeri lengkap
            <ArrowUpRightIcon size={18} aria-hidden="true" />
          </Link>
        </div>
        <div className={s.galleryGrid}>
          {branchGallery.map((branch) => (
            <figure
              className={`${s.galleryCard}${branch.featured ? ` ${s.galleryFeatured}` : ""}`}
              key={branch.image}
            >
              <Image
                src={branch.image}
                alt={branch.alt}
                fill
                sizes={
                  branch.featured
                    ? "(max-width: 767px) 100vw, 58vw"
                    : "(max-width: 767px) 100vw, 42vw"
                }
              />
            </figure>
          ))}
        </div>
      </section>
      <MeetingRoomTeaser />
      <div className={s.partnerFooter}>
        <a href={site.tren}>
          Pelajari kemitraan <ArrowUpRightIcon size={18} aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}
