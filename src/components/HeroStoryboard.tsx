"use client";
import { useEffect, useRef, type CSSProperties } from "react";
import Image from "next/image";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import s from "../app/hero.module.css";

type Vars = CSSProperties & Record<`--${string}`, string>;

/* Bercak cahaya matahari yang lolos dari sela daun, jatuh di meja. */
const dapples: Vars[] = [
  { "--x": "8%", "--y": "78%", "--w": "16%", "--d": "9s", "--delay": "-2s" },
  { "--x": "27%", "--y": "90%", "--w": "11%", "--d": "11s", "--delay": "-6s" },
  { "--x": "52%", "--y": "84%", "--w": "14%", "--d": "8s", "--delay": "-1s" },
  { "--x": "74%", "--y": "92%", "--w": "18%", "--d": "12s", "--delay": "-4s" },
  { "--x": "88%", "--y": "76%", "--w": "12%", "--d": "10s", "--delay": "-8s" },
];

/* Lampu di balik jendela yang berkelip saat malam. */
const lights: Vars[] = [
  {
    "--x": "31%",
    "--y": "34%",
    "--s": "0.9%",
    "--d": "3.1s",
    "--delay": "-0.4s",
  },
  {
    "--x": "38%",
    "--y": "21%",
    "--s": "0.6%",
    "--d": "4.2s",
    "--delay": "-2.1s",
  },
  {
    "--x": "47%",
    "--y": "38%",
    "--s": "1.1%",
    "--d": "3.6s",
    "--delay": "-1.2s",
  },
  {
    "--x": "55%",
    "--y": "16%",
    "--s": "0.7%",
    "--d": "5s",
    "--delay": "-3.3s",
  },
  {
    "--x": "69%",
    "--y": "27%",
    "--s": "1.3%",
    "--d": "2.8s",
    "--delay": "-0.9s",
  },
  {
    "--x": "76%",
    "--y": "41%",
    "--s": "0.8%",
    "--d": "4.6s",
    "--delay": "-2.7s",
  },
  {
    "--x": "84%",
    "--y": "19%",
    "--s": "1%",
    "--d": "3.4s",
    "--delay": "-1.8s",
  },
  {
    "--x": "91%",
    "--y": "36%",
    "--s": "1.2%",
    "--d": "3.9s",
    "--delay": "-0.2s",
  },
  {
    "--x": "96%",
    "--y": "12%",
    "--s": "0.7%",
    "--d": "4.4s",
    "--delay": "-3.9s",
  },
];

const steam: Vars[] = [
  { "--l": "18%", "--delay": "0s" },
  { "--l": "40%", "--delay": "-1.9s" },
  { "--l": "58%", "--delay": "-3.6s" },
];

const rings: Vars[] = [
  { "--delay": "0s" },
  { "--delay": "-1.4s" },
  { "--delay": "-2.8s" },
];

const headline = [
  { text: "Tempat bertemu.", muted: false },
  { text: "Ruang untuk terhubung.", muted: true },
];

/* Storyboard Figma: siang → sore → senja → malam → masuk chapter TREN. */
export function HeroStoryboard() {
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const mm = gsap.matchMedia();
    mm.add(
      "(prefers-reduced-motion: no-preference)",
      () => {
        const node = root.current;
        if (!node) return;
        node.dataset.motion = "active";
        const q = gsap.utils.selector(node);
        const tl = gsap.timeline({
          defaults: { ease: "none" },
          scrollTrigger: {
            trigger: node,
            start: "top top",
            end: "bottom bottom",
            scrub: 0.6,
            invalidateOnRefresh: true,
          },
        });
        // Siang (diam) → sore → senja → malam (diam) → keluar ke TREN.
        // Cahaya di dalam foto ikut bergeser: sinar putih siang menjadi
        // sinar oranye yang lebih miring, lalu padam dan lampu malam menyala.
        tl.fromTo(
          q("[data-media]"),
          { scale: 1 },
          { scale: 1.08, duration: 5.2 },
          0,
        )
          .to(node, { "--frame": "#efd9bb", duration: 1 }, 0.6)
          .to(q("[data-phase='sore']"), { autoAlpha: 1, duration: 1 }, 0.6)
          .to(q("[data-life='siang']"), { autoAlpha: 0, duration: 1 }, 0.6)
          .to(q("[data-life='sore']"), { autoAlpha: 1, duration: 1 }, 0.6)
          .to(q("[data-daylight]"), { autoAlpha: 0, duration: 1.4 }, 1.4)
          .to(node, { "--frame": "#4a3122", duration: 1 }, 1.8)
          .to(q("[data-phase='senja']"), { autoAlpha: 0.8, duration: 1 }, 1.8)
          .to(q("[data-life='sore']"), { autoAlpha: 0, duration: 1 }, 2)
          .to(node, { "--frame": "#0a0908", duration: 1 }, 3)
          .to(q("[data-phase='malam']"), { autoAlpha: 1, duration: 1 }, 3)
          .to(q("[data-life='malam']"), { autoAlpha: 1, duration: 1 }, 3.2)
          .to(node, { "--steam": 0.9, "--signal": 0.8, duration: 1 }, 3)
          .set(
            q("[data-phase='sore'], [data-phase='senja']"),
            { autoAlpha: 0 },
            4,
          )
          .to(q("[data-hero-ui]"), { autoAlpha: 0, y: -24, duration: 0.7 }, 5)
          .to(
            q("[data-hero-card]"),
            { autoAlpha: 0, scale: 0.96, duration: 0.8 },
            5.2,
          );

        // Intro: kata-kata judul muncul dari kabur ke tajam, seperti uap
        // kopi yang menipis; foto mundur pelan ke posisi.
        const header = document.querySelectorAll(
          ".site-header .brand-lockup, .site-header .nav-panel",
        );
        gsap
          .timeline({ defaults: { ease: "power3.out" }, delay: 0.1 })
          .to(
            q("[data-intro-media]"),
            { scale: 1, duration: 2.4, ease: "power2.out" },
            0,
          )
          .fromTo(
            q("[data-intro='word']"),
            { autoAlpha: 0, yPercent: 40, filter: "blur(14px)" },
            {
              autoAlpha: 1,
              yPercent: 0,
              filter: "blur(0px)",
              duration: 1.2,
              stagger: 0.07,
            },
            0.3,
          )
          .fromTo(
            header,
            { autoAlpha: 0, y: -14 },
            { autoAlpha: 1, y: 0, duration: 0.9, stagger: 0.08 },
            0.4,
          )
          .fromTo(
            q("[data-intro='fade']"),
            { autoAlpha: 0, y: 18 },
            { autoAlpha: 1, y: 0, duration: 0.9, stagger: 0.12 },
            0.9,
          );
        return () => {
          delete node.dataset.motion;
        };
      },
      root,
    );
    return () => mm.revert();
  }, []);
  return (
    <section
      id="beranda"
      className={s.hero}
      ref={root}
      aria-labelledby="hero-title"
    >
      <div className={s.stage}>
        <div className={s.daylight} data-daylight aria-hidden="true" />
        <div className={s.card} data-hero-card>
          <div className={s.media} data-media>
            <div className={s.mediaIntro} data-intro-media>
              {/* Scene memakai rasio foto, jadi animasi di dalamnya selalu
                  menempel pada cangkir dan router di semua ukuran layar. */}
              <div className={s.scene}>
                <Image
                  src="/images/hero/hero-siang.webp"
                  alt="Secangkir latte dan router TREN di meja kayu dekat jendela hijau pada siang hari"
                  fill
                  loading="eager"
                  fetchPriority="high"
                  quality={90}
                  sizes="(max-width: 767px) 340vw, 100vw"
                  className={s.photo}
                />
                <div className={`${s.phase} ${s.sore}`} data-phase="sore" />
                <div className={`${s.phase} ${s.senja}`} data-phase="senja" />
                <div className={s.phase} data-phase="malam">
                  <Image
                    src="/images/hero/hero-malam.webp"
                    alt=""
                    fill
                    quality={90}
                    sizes="(max-width: 767px) 340vw, 100vw"
                    className={s.photo}
                  />
                </div>
                <div className={s.life} aria-hidden="true">
                  <span className={s.beam} data-life="siang" />
                  <span className={s.dapples} data-life="siang">
                    {dapples.map((style, i) => (
                      <i key={i} style={style} />
                    ))}
                  </span>
                  <span
                    className={`${s.beam} ${s.beamSore}`}
                    data-life="sore"
                  />
                  <span className={s.lamp} data-life="malam" />
                  <span className={s.lights} data-life="malam">
                    {lights.map((style, i) => (
                      <i key={i} style={style} />
                    ))}
                  </span>
                  <span className={s.rings}>
                    {rings.map((style, i) => (
                      <i key={i} style={style} />
                    ))}
                  </span>
                  <span className={s.led} />
                  <span className={s.steam}>
                    {steam.map((style, i) => (
                      <i key={i} style={style} />
                    ))}
                  </span>
                </div>
              </div>
            </div>
          </div>
          <div
            className={`${s.daylight} ${s.daylightInner}`}
            data-daylight
            aria-hidden="true"
          />
          <div className={s.shade} />
          <div className={s.ui} data-hero-ui>
            <div className={s.copy}>
              <h1 id="hero-title" className={s.title}>
                {headline.map((line) => (
                  <span
                    key={line.text}
                    className={`${s.line} ${line.muted ? s.lineMuted : ""}`}
                  >
                    {line.text.split(" ").map((word, i) => (
                      <span key={i}>
                        {i > 0 && " "}
                        <span
                          className={`${s.word} ${s.introPending}`}
                          data-intro="word"
                        >
                          {word}
                        </span>
                      </span>
                    ))}
                  </span>
                ))}
              </h1>
              <p className={`${s.lede} ${s.introPending}`} data-intro="fade">
                Nikmati kopi favoritmu.
                <br />
                Tetap terhubung bersama TREN.
              </p>
            </div>
            <a
              className={`${s.cta} ${s.introPending}`}
              href="#tren"
              data-intro="fade"
            >
              Jelajahi TREN <span aria-hidden="true">↗</span>
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
