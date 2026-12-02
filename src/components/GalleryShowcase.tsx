"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import s from "./GalleryShowcase.module.css";

type Photo = {
  src: string;
  alt: string;
  title: string;
  copy: string;
  position?: string;
};

export function GalleryShowcase({ photos }: { photos: readonly Photo[] }) {
  const [visible, setVisible] = useState<Set<string>>(() => new Set());
  const gallery = useRef<HTMLElement>(null);
  const entries = useRef<(HTMLElement | null)[]>([]);

  useEffect(() => {
    gallery.current?.setAttribute("data-ready", "true");
    const observer = new IntersectionObserver(
      (observed) => {
        observed.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const id = entry.target.getAttribute("data-photo-id");
          if (id) setVisible((current) => new Set(current).add(id));
          observer.unobserve(entry.target);
        });
      },
      { rootMargin: "0px 0px -12%", threshold: 0.16 },
    );
    entries.current.forEach((entry) => entry && observer.observe(entry));
    return () => observer.disconnect();
  }, []);

  return (
    <section
      className={s.gallery}
      data-ready="false"
      aria-label="Koleksi foto TREN"
      ref={gallery}
    >
      {photos.map((photo, index) => (
        <article
          className={s.item}
          data-visible={visible.has(photo.src)}
          data-photo-id={photo.src}
          key={photo.src}
          ref={(element) => {
            entries.current[index] = element;
          }}
        >
          <figure className={s.photo}>
            <Image
              src={photo.src}
              alt={photo.alt}
              fill
              sizes="(max-width: 767px) 100vw, 46vw"
              style={
                photo.position ? { objectPosition: photo.position } : undefined
              }
            />
          </figure>
          <div className={s.copy}>
            <span>0{index + 1}</span>
            <h2>{photo.title}</h2>
            <p>{photo.copy}</p>
          </div>
        </article>
      ))}
    </section>
  );
}
