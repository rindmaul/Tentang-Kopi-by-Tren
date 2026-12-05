"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import s from "./tren-logo.module.css";

/**
 * Logo TREN + tagline. Saat masuk viewport logo muncul (fade + scale),
 * lalu kilau menyapu sekali; tagline menyusul.
 */
export function TrenLogo({ titleId }: { titleId: string }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = root.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        node.dataset.seen = "true";
        observer.disconnect();
      },
      { threshold: 0.5 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return (
    <div className={s.lockup} ref={root}>
      <h2 id={titleId} className={s.mark}>
        <Image
          src="/images/TREN-logo-HD-transparent.png"
          width={4686}
          height={1308}
          alt="TREN"
          sizes="(max-width: 1250px) 72vw, 900px"
        />
        <span className={s.sweep} aria-hidden="true" />
      </h2>
      {/* Pembungkus luar dipudarkan GSAP di TrenStory; span dalam oleh CSS. */}
      <p className={s.tagline} data-tren-tagline>
        <span>Your Internet &amp; Financial Solutions</span>
      </p>
    </div>
  );
}
