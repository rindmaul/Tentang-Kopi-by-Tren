"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import type {
  TrenGalleryPhoto,
  TrenGalleryStory,
} from "@/content/tren-gallery";
import s from "./GalleryShowcase.module.css";

type GalleryShowcaseProps = {
  stories: readonly TrenGalleryStory[];
  photos: readonly TrenGalleryPhoto[];
};

export function GalleryShowcase({ stories, photos }: GalleryShowcaseProps) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = root.current;
    if (!container) return;

    const items = Array.from(
      container.querySelectorAll<HTMLElement>("[data-gallery-reveal]"),
    );
    if (!items.length) return;

    const revealAll = () => {
      items.forEach((item) => {
        item.dataset.revealed = "true";
      });
    };

    if (
      typeof IntersectionObserver === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      revealAll();
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          (entry.target as HTMLElement).dataset.revealed = "true";
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.1 },
    );

    items.forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={root} className={s.root}>
      <div className={s.stories}>
        {stories.map((story, index) => {
          const reverse = index % 2 === 1;
          const number = String(index + 1).padStart(2, "0");
          const titleId = `gallery-story-${index + 1}-title`;

          return (
            <article
              className={s.story}
              data-gallery-reveal
              data-reverse={reverse ? "true" : undefined}
              key={story.title}
              aria-labelledby={titleId}
            >
              <figure className={s.figure}>
                <div className={s.frame}>
                  <div className={s.media} style={{ aspectRatio: story.ratio }}>
                    <Image
                      src={story.src}
                      alt={story.alt}
                      fill
                      sizes="(max-width: 859px) calc(100vw - 40px), (max-width: 1160px) 58vw, 640px"
                      style={
                        story.position
                          ? { objectPosition: story.position }
                          : undefined
                      }
                    />
                  </div>
                </div>
                <figcaption className={s.number}>{number}</figcaption>
              </figure>
              <div className={s.copy}>
                <p className={s.label}>
                  <span className={s.labelLine} aria-hidden="true" />
                  {story.label}
                </p>
                <h2 id={titleId}>{story.title}</h2>
                <p className={s.lead}>{story.lead}</p>
                <p className={s.body}>{story.body}</p>
                {story.quote ? (
                  <blockquote className={s.quote}>{story.quote}</blockquote>
                ) : null}
              </div>
            </article>
          );
        })}
      </div>

      <section
        className={s.collection}
        aria-labelledby="gallery-collection-title"
      >
        <header className={s.collectionHeader}>
          <p className={s.eyebrow}>KOLEKSI GALERI</p>
          <h2 id="gallery-collection-title">Momen yang menghubungkan.</h2>
        </header>
        <div className={s.masonry}>
          {photos.map((photo) => (
            <figure
              className={s.masonryItem}
              data-gallery-reveal
              key={photo.src}
            >
              <Image
                src={photo.src}
                alt={photo.alt}
                width={photo.width}
                height={photo.height}
                sizes="(max-width: 519px) calc(100vw - 40px), (max-width: 859px) calc(50vw - 27px), (max-width: 1160px) 33vw, 360px"
              />
            </figure>
          ))}
        </div>
      </section>
    </div>
  );
}
