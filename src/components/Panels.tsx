import Image from "next/image";
import type { CSSProperties } from "react";
import s from "./hero-stage.module.css";

type Photo = {
  src: string;
  alt: string;
  /** Jarak dari atas dan tinggi kolom, relatif terhadap area foto. */
  top: string;
  height: string;
  position?: string;
};

type Panel = {
  label: string;
  photos: readonly [Photo, Photo];
  link: { href: string; label: string };
  late?: boolean;
};

// Empat foto disusun naik-turun: tinggi, pendek di atas, tinggi di bawah,
// pendek. Tautan menempel di bawah foto pertama tiap panel.
const panels: readonly Panel[] = [
  {
    label: "Tentang Kopi",
    photos: [
      {
        src: "/images/kopi-1.jpg",
        alt: "Es kopi susu di meja marmer hitam",
        top: "11%",
        height: "74%",
      },
      {
        src: "/images/kopi-2.jpg",
        alt: "Mesin espresso dan penggiling kopi di meja bar",
        top: "0%",
        height: "52%",
        position: "22% center",
      },
    ],
    link: { href: "#kopi", label: "Lihat kafe" },
  },
  {
    label: "TREN",
    photos: [
      {
        src: "/images/tren-1.jpg",
        alt: "Dinding kantor TREN dengan logo besar",
        top: "28%",
        height: "72%",
        position: "22% 34%",
      },
      {
        src: "/images/tren-2.jpg",
        alt: "Foto bersama dalam acara TREN",
        top: "11%",
        height: "52%",
      },
    ],
    link: { href: "#tren", label: "Kenali TREN" },
    late: true,
  },
];

/** Dua panel yang naik dari bawah layar; posisinya dikendalikan --p. */
export function Panels() {
  return (
    <div className={s.panels}>
      {panels.map((panel) => (
        <section
          key={panel.label}
          className={`${s.panel} ${panel.late ? s.panelLate : ""}`}
          aria-label={panel.label}
        >
          {panel.photos.map((photo, i) => (
            <div
              key={photo.src}
              className={s.column}
              style={
                { "--top": photo.top, "--h": photo.height } as CSSProperties
              }
            >
              <div className={s.photo}>
                <Image
                  src={photo.src}
                  alt={photo.alt}
                  fill
                  sizes="(max-width: 720px) 50vw, 25vw"
                  style={{ objectPosition: photo.position }}
                />
              </div>
              {i === 0 && (
                <a className={s.link} href={panel.link.href}>
                  {panel.link.label}
                </a>
              )}
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
