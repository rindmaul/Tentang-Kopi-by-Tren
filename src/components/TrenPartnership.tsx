"use client";
import { useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRightIcon } from "@phosphor-icons/react";
import { MeetingRoomTeaser } from "@/components/MeetingRoomTeaser";
import s from "../app/tren-chapter.module.css";
const benefits = [
  {
    title: "Potensi pendapatan",
    copy: "Berkembang sesuai aktivitas dan ketentuan program.",
    illustration: "income",
  },
  {
    title: "Pembayaran cepat",
    copy: "Informasi komisi dan jadwal pembayaran yang jelas.",
    illustration: "payment",
  },
  {
    title: "Reward & bonus",
    copy: "Apresiasi sesuai pencapaian dan program yang berlaku.",
    illustration: "reward",
  },
  {
    title: "Komunitas bisnis",
    copy: "Bertemu, belajar, dan saling mendukung.",
    illustration: "community",
  },
  {
    title: "Waktu fleksibel",
    copy: "Atur aktivitas bisnis sesuai keseharianmu.",
    illustration: "calendar",
  },
  {
    title: "Sistem & dukungan",
    copy: "Materi, pelatihan, dan pendampingan untuk bertumbuh.",
    illustration: "support",
  },
] as const;

type IllustrationName = (typeof benefits)[number]["illustration"];

function IncomeIllustration() {
  const bars = [
    [22, 38],
    [30, 52],
    [24, 66],
    [34, 78],
    [26, 90],
    [30, 100],
  ];
  return (
    <div className={s.incomeChart} aria-hidden="true">
      {bars.map(([rest, height], index) => (
        <i
          key={height}
          style={
            {
              "--rest": `${rest}%`,
              "--height": `${height}%`,
              "--delay": `${index * 70}ms`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

function PaymentIllustration() {
  return (
    <div className={s.timeline} aria-hidden="true">
      <span className={s.timelineLine} />
      {["Komisi", "Proses", "Pencairan"].map((label, index) => (
        <div
          className={s.timelineStep}
          key={label}
          style={{ "--delay": `${index * 320}ms` } as React.CSSProperties}
        >
          <i />
          {label}
        </div>
      ))}
    </div>
  );
}

function RewardIllustration() {
  return (
    <div className={s.rewards} aria-hidden="true">
      {["★", "✦", "♜"].map((icon, index) => (
        <i
          key={icon}
          style={{ "--delay": `${index * 90}ms` } as React.CSSProperties}
        >
          {icon}
        </i>
      ))}
    </div>
  );
}

function CommunityIllustration() {
  return (
    <svg className={s.communityGlobe} viewBox="0 0 120 120" aria-hidden="true">
      <g className={s.globeSphere}>
        <circle cx="60" cy="60" r="34" />
        <ellipse cx="60" cy="60" rx="12" ry="34" />
        <ellipse cx="60" cy="60" rx="24" ry="34" />
        <path d="M28.8 47Q60 54 91.2 47" />
        <path d="M26 60h68" />
        <path d="M28.8 73Q60 66 91.2 73" />
      </g>
      <g className={s.globeConnections}>
        <path d="M36 68Q60 38 84 52" />
        <path d="M36 68Q52 86 72 78" />
        <path d="M60 30Q44 50 36 68" />
      </g>
      <g transform="rotate(-28 60 60)">
        <g className={s.globeOrbitA}>
          <ellipse cx="60" cy="60" rx="50" ry="18" />
          <circle cx="110" cy="60" r="2.8" />
          <circle cx="10" cy="60" r="2.8" />
        </g>
      </g>
      <g transform="rotate(32 60 60)">
        <g className={s.globeOrbitB}>
          <ellipse cx="60" cy="60" rx="46" ry="14" />
          <circle cx="106" cy="60" r="2.4" />
          <circle cx="14" cy="60" r="2.4" />
        </g>
      </g>
      <g className={s.globeNodes}>
        {[
          [60, 30, 4],
          [36, 68, 3.6],
          [84, 52, 3.6],
          [72, 78, 3],
        ].map(([cx, cy, r], index) => (
          <g
            key={`${cx}-${cy}`}
            style={
              {
                "--delay": `${index * 220}ms`,
              } as React.CSSProperties
            }
          >
            <circle className={s.globeHalo} cx={cx} cy={cy} r={r + 5} />
            <circle cx={cx} cy={cy} r={r} />
          </g>
        ))}
      </g>
    </svg>
  );
}

function CalendarIllustration() {
  const selected = new Set([3, 5, 9, 12, 16, 19, 23]);
  let selectedIndex = 0;
  return (
    <div className={s.calendar} aria-hidden="true">
      <div className={s.calendarRings}>
        <i />
        <i />
      </div>
      <div className={s.calendarHeader} />{" "}
      <div className={s.calendarDays}>
        {Array.from({ length: 28 }, (_, index) => {
          const isSelected = selected.has(index);
          const delay = isSelected ? selectedIndex++ * 90 : 0;
          return (
            <i
              key={index}
              className={isSelected ? s.selectedDay : undefined}
              style={{ "--delay": `${delay}ms` } as React.CSSProperties}
            />
          );
        })}
      </div>
    </div>
  );
}

function SupportIllustration() {
  return (
    <div className={s.supportList} aria-hidden="true">
      {["Materi", "Pelatihan", "Pendampingan"].map((label, index) => (
        <div
          key={label}
          style={{ "--delay": `${index * 250}ms` } as React.CSSProperties}
        >
          <i>✓</i>
          {label}
        </div>
      ))}
    </div>
  );
}

function BenefitIllustration({ name }: { name: IllustrationName }) {
  if (name === "income") return <IncomeIllustration />;
  if (name === "payment") return <PaymentIllustration />;
  if (name === "reward") return <RewardIllustration />;
  if (name === "community") return <CommunityIllustration />;
  if (name === "calendar") return <CalendarIllustration />;
  return <SupportIllustration />;
}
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
      "/images/foto-foto/foto%20foto/3%20foto%20TREN%20utama/foto%201.jpeg",
    alt: "Sudut dinding kayu dengan logo TREN dan kursi kayu",
    featured: true,
    position: "50% 0%",
  },
  {
    image: "/images/foto-foto/foto%20foto/Galeri%20Tren/foto%208.jpeg",
    alt: "Ruangan presentasi TREN dengan TV dan logo TREN",
  },
  {
    image:
      "/images/foto-foto/foto%20foto/3%20foto%20TREN%20utama/foto%203%20perangkat%20tren.jpeg",
    alt: "Perangkat TREN di atas meja kayu",
    position: "75% 55%",
  },
];
export function TrenPartnership() {
  const benefitsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const list = benefitsRef.current;
    if (!list || !window.matchMedia("(hover: none)").matches) return;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.setAttribute("data-in-view", "true");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.35 },
    );
    const cards = Array.from(list.children);
    cards.forEach((card) => observer.observe(card));
    return () => observer.disconnect();
  }, []);

  return (
    <section
      id="kemitraan"
      className={s.partnership}
      aria-labelledby="partnership-title"
    >
      <p className={s.label}>GROW WITH TREN</p>
      <h2 id="partnership-title">
        Bangun peluang dan sukses
        <br />
        bersama TREN
      </h2>
      <p className={s.lede}>
        Lebih dari pengguna produk. Jadilah bagian dari ekosistem bisnis yang
        membuka ruang untuk belajar, terhubung, dan tumbuh bersama.
      </p>
      <div className={s.benefits} ref={benefitsRef}>
        {benefits.map(({ title, copy, illustration }) => (
          <div key={title} className={s.benefitCard} tabIndex={0}>
            <div className={s.benefitCopy}>
              <h3>{title}</h3>
              <p>{copy}</p>
            </div>
            <div className={s.benefitIllustration}>
              <BenefitIllustration name={illustration} />
            </div>
          </div>
        ))}
      </div>
      <section className={s.gallery} aria-labelledby="branch-gallery-title">
        <div className={s.galleryHeading}>
          <div>
            <p className={s.label}>GALERI TREN</p>
            <h3 id="branch-gallery-title">Bersama TREN semakin NGETREN</h3>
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
    </section>
  );
}
