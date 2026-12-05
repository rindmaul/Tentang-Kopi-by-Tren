"use client";

import { useEffect, useRef } from "react";
import s from "./community-globe.module.css";

/**
 * Memuat globe Three.js hanya saat kartu mendekati viewport. Selama WebGL
 * belum siap, bola CSS tetap tampil sebagai fallback.
 */
export function CommunityGlobe({ className }: { className?: string }) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let disposed = false;
    let cleanup: (() => void) | null = null;
    let started = false;
    let observer: IntersectionObserver | null = null;

    const start = () => {
      if (started || disposed) return;
      started = true;
      import("./community-globe")
        .then(({ createCommunityGlobe }) => {
          if (disposed) return;
          const dispose = createCommunityGlobe(host);
          if (!dispose) return;
          cleanup = dispose;
          host.dataset.ready = "true";
        })
        .catch(() => {
          /* Biarkan fallback CSS tampil bila WebGL tidak tersedia. */
        });
    };

    if ("IntersectionObserver" in window) {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            start();
            observer?.disconnect();
            observer = null;
          }
        },
        { rootMargin: "240px" },
      );
      observer.observe(host);
    } else {
      start();
    }

    return () => {
      disposed = true;
      observer?.disconnect();
      cleanup?.();
    };
  }, []);

  return (
    <div
      ref={hostRef}
      className={`${s.globe}${className ? ` ${className}` : ""}`}
      aria-hidden="true"
    >
      <span className={s.fallback} />
    </div>
  );
}
