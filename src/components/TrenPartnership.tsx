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
// Foto utama TREN — sama dengan 3 foto utama di halaman galeri.
type BranchPhoto = {
  image: string;
  alt: string;
  featured?: boolean;
  position?: string;
};
const branchGallery: BranchPhoto[] = [
  {
    image:
      "/images/foto-foto/foto%20foto/3%20foto%20TREN%20utama/WhatsApp%20Image%202026-09-26%20at%2009.26.51.jpeg",
    alt: "Sudut dinding kayu dengan logo TREN dan kursi kayu",
    featured: true,
    position: "50% 0%",
  },
  {
    image:
      "/images/foto-foto/foto%20foto/3%20foto%20TREN%20utama/WhatsApp%20Image%202026-09-26%20at%2009.26.56.jpeg",
    alt: "Ruangan presentasi TREN dengan TV dan logo TREN",
  },
  {
    image:
      "/images/foto-foto/foto%20foto/3%20foto%20TREN%20utama/WhatsApp%20Image%202026-09-26%20at%2009.26.563.jpeg",
    alt: "Ruang pertemuan TREN dengan kursi dan logo TREN di dinding",
    position: "75% 50%",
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
            <p className={s.label}>GALERI TREN</p>
            <h3 id="branch-gallery-title">Bersama TREN semakin NGETREN.</h3>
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
                style={
                  branch.position
                    ? { objectPosition: branch.position }
                    : undefined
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
