"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRightIcon } from "@phosphor-icons/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { MinimumSpendNote } from "@/components/MinimumSpendNote";
import s from "../app/tren-chapter.module.css";

const roomPhotos = [
  {
    src: "/images/meeting-room-latter-u.jpeg",
    alt: "Suasana gathering di ruang meeting TREN",
    position: "20% 50%",
  },
  {
    src: "/images/meeting-room-audience.jpeg",
    alt: "Para peserta duduk mengikuti sesi di ruang meeting TREN",
    position: "50% 70%",
  },
  {
    src: "/images/meeting-room-seminar-korporat.jpg",
    alt: "Seminar korporat berlangsung di ruang modern TREN",
    position: "center 60%",
  },
];

const AUTOPLAY_MS = 5000;
const SWIPE_MIN_PX = 40;
const RESUME_DELAY_MS = 6000;

export function MeetingRoomTeaser() {
  const [activePhoto, setActivePhoto] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const resumeTimer = useRef<number | null>(null);

  const go = useCallback((step: number) => {
    setActivePhoto(
      (index) => (index + step + roomPhotos.length) % roomPhotos.length,
    );
  }, []);

  // Geser otomatis tiap 5 detik. Timer diulang setiap ganti foto,
  // berhenti saat disentuh/hover, dan nonaktif bila reduced-motion.
  useEffect(() => {
    if (paused) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => {
      setActivePhoto((index) => (index + 1) % roomPhotos.length);
    }, AUTOPLAY_MS);
    return () => window.clearInterval(id);
  }, [paused, activePhoto]);

  useEffect(
    () => () => {
      if (resumeTimer.current) window.clearTimeout(resumeTimer.current);
    },
    [],
  );

  const pauseBriefly = () => {
    setPaused(true);
    if (resumeTimer.current) window.clearTimeout(resumeTimer.current);
    resumeTimer.current = window.setTimeout(
      () => setPaused(false),
      RESUME_DELAY_MS,
    );
  };

  const photo = roomPhotos[activePhoto];

  return (
    <section
      id="meeting-room"
      className={s.meetingTeaser}
      aria-labelledby="meeting-teaser-title"
    >
      <div
        className={s.meetingTeaserPhoto}
        role="group"
        aria-roledescription="carousel"
        aria-label="Foto ruang meeting TREN"
        onPointerDown={(event) => {
          // Pointer Events mencakup mouse laptop + sentuhan
          touchStartX.current = event.clientX;
          setPaused(true);
          if (resumeTimer.current) window.clearTimeout(resumeTimer.current);
          event.currentTarget.setPointerCapture?.(event.pointerId);
        }}
        onPointerUp={(event) => {
          const startX = touchStartX.current;
          touchStartX.current = null;
          if (startX != null) {
            const dx = event.clientX - startX;
            if (Math.abs(dx) > SWIPE_MIN_PX) go(dx < 0 ? 1 : -1);
          }
          // Mouse diatur oleh hover; sentuhan lanjut timer resume
          if (event.pointerType !== "mouse") pauseBriefly();
        }}
        onPointerCancel={() => {
          touchStartX.current = null;
          pauseBriefly();
        }}
        onDragStart={(event) => event.preventDefault()}
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
      >
        <Image
          key={photo.src}
          className={s.meetingTeaserSlide}
          src={photo.src}
          alt={photo.alt}
          fill
          sizes="(max-width: 767px) 100vw, (max-width: 1199px) 42vw, 38vw"
          style={{ objectPosition: photo.position }}
        />
        <div className={s.meetingTeaserPhotoFooter}>
          <div className={s.meetingTeaserDots} aria-hidden="true">
            {roomPhotos.map((item, index) => (
              <span key={item.src} data-active={index === activePhoto} />
            ))}
          </div>
        </div>
      </div>
      <div className={s.meetingTeaserCopy}>
        <p className={s.meetingTeaserEyebrow}>RESERVASI RUANGAN</p>
        <h3 id="meeting-teaser-title">
          Meeting Room
          <br />
          <span>by</span> <span>TREN</span>
        </h3>
        <p>
          Meeting, gathering, arisan, hingga acara spesial dalam ruang indoor
          maupun outdoor yang siap disesuaikan dengan kebutuhanmu.
        </p>
        <ul className={s.meetingTeaserTags} aria-label="Jenis penggunaan">
          <li>Indoor &amp; outdoor</li>
          <li>Meeting &amp; gathering</li>
          <li>Acara spesial</li>
        </ul>
        <div className={s.meetingTeaserBooking}>
          <div className={s.meetingTeaserMeta}>
            <span>Mulai dari</span>
            <strong>Rp500.000</strong>
            <small>2 jam penggunaan</small>
          </div>
          <Link
            href="/meeting-room/reservasi"
            className={s.meetingTeaserButton}
          >
            Cek ketersediaan &amp; reservasi
            <ArrowRightIcon size={18} aria-hidden="true" />
          </Link>
        </div>
        <MinimumSpendNote className={s.meetingTeaserFnb} />
        <Link href="/meeting-room" className={s.meetingTeaserLink}>
          Lihat detail Meeting Room{" "}
          <ArrowRightIcon size={16} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
