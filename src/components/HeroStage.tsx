"use client";

import Image from "next/image";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import s from "./hero-stage.module.css";

type VideoSource = { src: string; type: string };

type Props = {
  /** Sumber video timelapse, urut dari format yang paling diutamakan. */
  sources: readonly VideoSource[];
  poster: string;
  posterAlt: string;
  /** Tiga gambar (siang, senja, malam) pengganti video. */
  fallbackStills: readonly [string, string, string];
  /** Panel yang naik saat halaman digulir. */
  children: ReactNode;
};

/** Titik progres tempat tombol "Jelajahi" berhenti: kedua panel sudah naik. */
const EXPLORE_AT = 0.85;
/** Di bawah titik ini teks hero masih terlihat; di atasnya panel mulai naik. */
const PANELS_FROM = 0.2;
/**
 * Konstanta waktu (detik) inersia scroll. Nilai --p mengejar posisi scroll
 * secara bertahap, jadi tiap putaran roda mouse tidak membuat panel melompat.
 */
const SMOOTH_TAU = 0.08;
/** Detik terakhir video dipudarkan ke poster supaya loop tidak melompat. */
const LOOP_FADE = 1.2;

type Mode = "video" | "stills" | "poster";

export function HeroStage({
  sources,
  poster,
  posterAlt,
  fallbackStills,
  children,
}: Props) {
  const stage = useRef<HTMLElement>(null);
  const media = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const node = stage.current;
    const box = media.current;
    const clip = video.current;
    if (!node || !box) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const saveData =
      (navigator as Navigator & { connection?: { saveData?: boolean } })
        .connection?.saveData === true;
    let failed = !clip || clip.networkState === clip.NETWORK_NO_SOURCE;
    let mode: Mode = "video";
    let inView = true;
    let p = 0; // progres sebenarnya dari posisi scroll
    let shown = 0; // progres yang sedang ditampilkan (--p), mengejar p
    let last = 0;
    let frame = 0;

    // Video hanya berjalan saat benar-benar terlihat.
    const syncVideo = () => {
      if (!clip) return;
      const play = mode === "video" && inView && p <= 0.98 && !document.hidden;
      if (!play) {
        if (!clip.paused) clip.pause();
        return;
      }
      if (!clip.paused) return;
      clip.play().catch((error: DOMException) => {
        // Autoplay ditolak (mis. mode hemat daya): pakai tiga gambar.
        if (error.name === "AbortError") return;
        failed = true;
        chooseMode();
      });
    };
    const chooseMode = () => {
      mode = reduced.matches
        ? "poster"
        : failed || saveData
          ? "stills"
          : "video";
      box.dataset.mode = mode;
      syncVideo();
    };

    const read = () => {
      const rect = node.getBoundingClientRect();
      const span = rect.height - window.innerHeight;
      p = span > 0 ? Math.min(1, Math.max(0, -rect.top / span)) : 0;
    };
    // Satu loop rAF: baca scroll, lalu --p mendekati p dengan peluruhan
    // eksponensial (tidak bergantung frame rate). Loop berhenti saat sudah
    // sampai, dan berjalan lagi pada scroll berikutnya.
    const tick = (now: number) => {
      read();
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
      last = now;
      if (reduced.matches) shown = p;
      else shown += (p - shown) * (1 - Math.exp(-dt / SMOOTH_TAU));
      if (Math.abs(p - shown) < 0.0004) shown = p;
      node.style.setProperty("--p", shown.toFixed(4));
      const phase = shown < PANELS_FROM ? "hero" : "panels";
      if (node.dataset.phase !== phase) node.dataset.phase = phase;
      syncVideo();
      if (shown !== p) frame = requestAnimationFrame(tick);
      else {
        frame = 0;
        last = 0;
      }
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(tick);
    };

    const onError = () => {
      failed = true;
      chooseMode();
    };
    const onPlaying = () => {
      box.dataset.playing = "true";
    };
    // Akhir video (malam) dipudarkan ke poster (siang), lalu video muncul
    // lagi dari frame pertama yang sama dengan poster.
    const onTime = () => {
      if (!clip || !Number.isFinite(clip.duration)) return;
      const ending = clip.duration - clip.currentTime < LOOP_FADE;
      if ((box.dataset.wrap === "true") !== ending) {
        box.dataset.wrap = String(ending);
      }
    };

    const lastSource = clip?.querySelector("source:last-of-type");
    lastSource?.addEventListener("error", onError);
    clip?.addEventListener("error", onError);
    clip?.addEventListener("playing", onPlaying);
    clip?.addEventListener("timeupdate", onTime);

    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      syncVideo();
    });
    observer.observe(node);

    reduced.addEventListener("change", chooseMode);
    document.addEventListener("visibilitychange", syncVideo);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    chooseMode();
    read();
    shown = p;
    onScroll();

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      lastSource?.removeEventListener("error", onError);
      clip?.removeEventListener("error", onError);
      clip?.removeEventListener("playing", onPlaying);
      clip?.removeEventListener("timeupdate", onTime);
      reduced.removeEventListener("change", chooseMode);
      document.removeEventListener("visibilitychange", syncVideo);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  const explore = () => {
    const node = stage.current;
    if (!node) return;
    const top = node.getBoundingClientRect().top + window.scrollY;
    const span = node.offsetHeight - window.innerHeight;
    window.scrollTo({
      top: top + span * EXPLORE_AT,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  };

  return (
    <section
      id="beranda"
      className={s.stage}
      ref={stage}
      aria-labelledby="hero-title"
      data-phase="hero"
      style={{ "--p": 0 } as CSSProperties}
    >
      <div className={s.pin}>
        <div className={s.media} ref={media} data-mode="video">
          {/* Poster tampil lebih dulu; video dan gambar pengganti di atasnya. */}
          <Image
            src={poster}
            alt={posterAlt}
            fill
            loading="eager"
            fetchPriority="high"
            quality={90}
            sizes="100vw"
            className={s.cover}
          />
          <div className={s.stills} aria-hidden="true">
            {fallbackStills.map((src) => (
              // eslint-disable-next-line @next/next/no-img-element -- lapisan dekoratif, baru dimuat saat video tidak dipakai
              <img
                key={src}
                src={src}
                alt=""
                loading="lazy"
                decoding="async"
                className={s.cover}
              />
            ))}
          </div>
          {sources.length > 0 && (
            <video
              ref={video}
              className={`${s.cover} ${s.video}`}
              poster={poster}
              muted
              loop
              playsInline
              preload="metadata"
              disablePictureInPicture
              aria-hidden="true"
              tabIndex={-1}
            >
              {sources.map((source) => (
                <source key={source.src} src={source.src} type={source.type} />
              ))}
            </video>
          )}
        </div>
        <div className={s.scrim} aria-hidden="true" />
        <div className={s.copy}>
          <h1 id="hero-title" className={s.title}>
            <span>Tempat bertemu.</span>
            <span className={s.muted}>Ruang untuk terhubung.</span>
          </h1>
          <p className={s.lede}>
            Nikmati kopi favoritmu. Tetap terhubung bersama TREN.
          </p>
          <button type="button" className={s.explore} onClick={explore}>
            Jelajahi
          </button>
        </div>
        <div className={s.dim} aria-hidden="true" />
        {children}
      </div>
    </section>
  );
}
