"use client";

import Image from "next/image";
import type { CSSProperties } from "react";
import { useEffect, useRef } from "react";
import {
  coffeeGalleryPhotos,
  coffeeGalleryStories,
} from "@/content/coffee-gallery";
import s from "./CoffeeGalleryStories.module.css";

const PIN_ROTATIONS = [-14, 11, -8, 16];

type PlacementStyle = CSSProperties & {
  "--col-start": number;
  "--col-end": number;
  "--row": number;
};

function placementStyle(
  columns: readonly [number, number],
  row: number,
): PlacementStyle {
  return {
    "--col-start": columns[0],
    "--col-end": columns[1],
    "--row": row,
  };
}

function imageSizes(columns: readonly [number, number], ratio: number) {
  const span = columns[1] - columns[0];
  const desktopVw = Math.round((span / 12) * 100);
  const desktopMax = Math.round((span / 12) * 1400);

  if (ratio >= 1.5) {
    return `(max-width: 759px) calc(100vw - 48px), (max-width: 1536px) ${desktopVw}vw, ${desktopMax}px`;
  }

  return `(max-width: 759px) calc(50vw - 28px), (max-width: 1536px) ${desktopVw}vw, ${desktopMax}px`;
}

function PinIcon() {
  return (
    <svg viewBox="0 0 44 18" fill="none" strokeLinecap="round">
      <g stroke="#80796d" strokeWidth="2.2">
        <path d="M9 5H30" />
        <path d="M9 13H34" />
        <circle cx="7" cy="9" r="4" />
        <path d="M30 5Q39 5 39 9T34 13" />
      </g>
      <g stroke="#ddd7c9" strokeWidth=".8">
        <path d="M10 4.4H29" />
        <path d="M10 12.4H33" />
      </g>
    </svg>
  );
}

export function CoffeeGalleryStories() {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const items = Array.from(
      root.querySelectorAll<HTMLElement>("[data-story-reveal]"),
    );
    if (!items.length) return;

    if (
      typeof IntersectionObserver === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      items.forEach((item) => item.classList.add(s.revealed));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add(s.revealed);
          observer.unobserve(entry.target);
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -6% 0px" },
    );

    items.forEach((item) => observer.observe(item));

    return () => observer.disconnect();
  }, []);

  let pinIndex = 0;

  return (
    <div ref={rootRef} className={s.stories}>
      {coffeeGalleryStories.map((section, sectionIndex) => {
        const framedOnRight = sectionIndex % 2 === 0;

        return (
          <section
            key={section.id}
            className={s.story}
            aria-labelledby={`${section.id}-title`}
            data-frame-side={framedOnRight ? "right" : "left"}
          >
            <div
              className={`${s.reveal} ${s.caption}`}
              data-story-reveal
              data-align={section.caption.align}
              style={placementStyle(
                section.caption.columns,
                section.caption.row,
              )}
            >
              <h2 id={`${section.id}-title`} className={s.title} lang="en">
                <em>{section.caption.italic}</em>
                <br />
                {section.caption.upright}
              </h2>
              <p className={s.subtitle}>{section.caption.subtitle}</p>
            </div>

            {section.photos.map((photo, photoIndex) => {
              const framed = Boolean(photo.framed);
              const pinRotation = framed
                ? PIN_ROTATIONS[pinIndex++ % PIN_ROTATIONS.length]
                : 0;
              const tilt = framed ? (framedOnRight ? 2 : -2) : 0;
              const source = coffeeGalleryPhotos[photo.photo];

              return (
                <div
                  key={`${section.id}-${photoIndex}`}
                  className={`${s.reveal} ${s.photoItem}`}
                  data-story-reveal
                  data-framed={framed ? "true" : undefined}
                  data-wide={photo.ratio >= 1.5 ? "true" : undefined}
                  style={placementStyle(photo.columns, photo.row)}
                >
                  <figure
                    className={`${s.photo} ${framed ? s.framed : ""}`}
                    style={{
                      aspectRatio: photo.ratio,
                      ...(framed
                        ? { transform: `rotate(${tilt}deg)` }
                        : undefined),
                    }}
                  >
                    {framed ? (
                      <span
                        className={s.pin}
                        style={{ transform: `rotate(${pinRotation}deg)` }}
                        aria-hidden="true"
                      >
                        <PinIcon />
                      </span>
                    ) : null}
                    <span className={s.media}>
                      <Image
                        src={source.src}
                        alt={source.alt}
                        fill
                        sizes={imageSizes(photo.columns, photo.ratio)}
                        style={
                          photo.objectPosition
                            ? { objectPosition: photo.objectPosition }
                            : undefined
                        }
                      />
                    </span>
                  </figure>
                </div>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
