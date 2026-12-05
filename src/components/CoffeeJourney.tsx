"use client";
import { useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import s from "../app/coffee-scene.module.css";

export function CoffeeJourney() {
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const mm = gsap.matchMedia();
    mm.add(
      {
        mobile: "(max-width:767px)",
        desktop: "(min-width:768px)",
        reduce: "(prefers-reduced-motion:reduce)",
      },
      (ctx) => {
        const node = root.current;
        if (!node || ctx.conditions?.reduce) return;
        const mobile = !!ctx.conditions?.mobile;
        node.dataset.motion = "active";
        const q = gsap.utils.selector(node);
        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: node,
            start: "top top",
            end: "bottom bottom",
            scrub: 0.55,
            invalidateOnRefresh: true,
            onUpdate: (self) =>
              node.toggleAttribute("data-pour-visible", self.progress > 0.43),
            onRefresh: (self) =>
              node.toggleAttribute("data-pour-visible", self.progress > 0.43),
          },
        });
        tl.to(
          q("[data-bridge-first]"),
          { autoAlpha: 0, y: -24, duration: 0.18 },
          0.32,
        )
          .fromTo(
            q("[data-bridge-second]"),
            { autoAlpha: 0, y: 28 },
            { autoAlpha: 1, y: 0, duration: 0.2 },
            0.46,
          )
          .fromTo(
            q("[data-warmth]"),
            { opacity: 0, scale: 0.65 },
            { opacity: 1, scale: 1.5, duration: 0.55 },
            0.42,
          )
          .to(
            q("[data-bridge-second]"),
            { autoAlpha: 0, y: -20, duration: 0.2 },
            0.86,
          )
          .to(q("[data-veil]"), { autoAlpha: 0, duration: 0.4 }, 0.91)
          .fromTo(
            q("[data-coffee-nav]"),
            { yPercent: 110 },
            { yPercent: 0, duration: 0.01 },
            1.13,
          )
          .fromTo(
            q("[data-first-drop]"),
            { y: -60, scale: 0.65, autoAlpha: 0 },
            {
              y: mobile ? 260 : 330,
              scale: 1,
              autoAlpha: 1,
              duration: 0.25,
              ease: "power2.in",
            },
            1.1,
          )
          .to(
            q("[data-first-drop]"),
            { autoAlpha: 0, scale: 0.3, duration: 0.08 },
            1.35,
          )
          .fromTo(
            q("[data-stream]"),
            { clipPath: "inset(0 0 100% 0)", autoAlpha: 0 },
            {
              clipPath: "inset(0 0 0% 0)",
              autoAlpha: 1,
              duration: 0.3,
              ease: "power2.in",
            },
            1.22,
          )
          .fromTo(
            q("[data-cup]"),
            {
              opacity: 0,
              y: mobile ? 45 : 80,
              rotation: -5,
              clipPath: "circle(0% at 52% 27%)",
            },
            {
              opacity: 1,
              y: 0,
              rotation: 0,
              clipPath: "circle(100% at 52% 27%)",
              duration: 0.42,
              ease: "power2.out",
            },
            1.34,
          )
          .fromTo(
            q("[data-spray]"),
            { x: 0, y: 0, scale: 0.3, autoAlpha: 0 },
            {
              x: (i: number) =>
                (i % 2 ? -1 : 1) * (mobile ? 70 : 130) * (1 + i * 0.12),
              y: (i: number) => -50 - i * 18,
              scale: 1,
              autoAlpha: 1,
              stagger: 0.025,
              duration: 0.16,
            },
            1.45,
          )
          .to(
            q("[data-spray]"),
            {
              y: (i: number) => 100 + i * 18,
              autoAlpha: 0,
              scale: 0.6,
              duration: 0.3,
              ease: "power2.in",
            },
            1.65,
          )
          .to(
            q("[data-stream]"),
            {
              clipPath: "inset(100% 0 0 0)",
              autoAlpha: 0,
              duration: 0.24,
              ease: "power1.in",
            },
            1.68,
          )
          .fromTo(
            q("[data-art]"),
            { x: 0, y: 0, scale: 1 },
            {
              x: mobile ? 0 : "-22vw",
              y: mobile ? "-13vh" : 0,
              scale: mobile ? 0.78 : 0.9,
              duration: 0.36,
              ease: "power2.inOut",
            },
            1.94,
          )
          .fromTo(
            q("[data-copy]"),
            { autoAlpha: 0, y: 22 },
            { autoAlpha: 1, y: 0, duration: 0.28 },
            2.12,
          )
          .fromTo(
            q("[data-corner]"),
            { autoAlpha: 0 },
            { autoAlpha: 1, duration: 0.2 },
            2.2,
          );
        return () => {
          delete node.dataset.motion;
          node.removeAttribute("data-pour-visible");
        };
      },
      root,
    );
    return () => mm.revert();
  }, []);

  // "Tentang Kopi" di navbar harus mendarat di bagian copy "Rasa yang
  // menggerakkan cerita", bukan di awal animasi pinned. Pada mode animasi,
  // copy baru terlihat di ujung rentang scroll, jadi kita lompat ke sana.
  useEffect(() => {
    const node = root.current;
    if (!node) return;
    const jump = () => {
      if (window.location.hash !== "#tentang-kopi") return;
      const reduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      if (reduced) {
        document
          .getElementById("tentang-kopi")
          ?.scrollIntoView({ block: "start" });
        return;
      }
      const top = node.offsetTop + node.offsetHeight - window.innerHeight;
      window.scrollTo({ top: Math.max(0, top), behavior: "auto" });
    };
    const timer = window.setTimeout(jump, 80);
    window.addEventListener("hashchange", jump);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("hashchange", jump);
    };
  }, []);

  return (
    <section
      ref={root}
      id="kopi"
      className={s.journey}
      aria-labelledby="coffee-title"
    >
      <div className={s.stage}>
        <div className={s.bridge} data-veil>
          <div className={s.warmth} data-warmth aria-hidden="true" />
          <p className={s.bridgeFirst} data-bridge-first>
            Terhubung membuka
            <br />
            banyak kemungkinan.
          </p>
          <p className={s.bridgeSecond} data-bridge-second>
            Termasuk kesempatan
            <br />
            <span>untuk duduk bersama.</span>
          </p>
        </div>
        <div className={s.firstDrop} data-first-drop aria-hidden="true" />
        <svg
          className={s.stream}
          data-stream
          viewBox="0 0 100 500"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="espresso-shine">
              <stop stopColor="#251006" />
              <stop offset=".28" stopColor="#6b2d0a" />
              <stop offset=".43" stopColor="#ca8140" />
              <stop offset=".52" stopColor="#66300f" />
              <stop offset=".8" stopColor="#321505" />
              <stop offset="1" stopColor="#9e5421" />
            </linearGradient>
          </defs>
          <path
            fill="url(#espresso-shine)"
            d="M29 -10 C17 47 49 87 47 136 C45 178 30 214 39 259 C47 300 62 334 52 382 C46 423 41 462 48 510 L66 510 C61 462 65 425 70 385 C77 339 62 298 58 255 C54 210 66 179 64 133 C62 84 44 43 53 -10 Z"
          />
          <path
            fill="none"
            stroke="#efb16c"
            strokeOpacity=".42"
            strokeWidth="2"
            d="M34 -5 C27 50 56 90 53 136 S37 213 46 257 S65 335 58 382 S49 461 55 505"
          />
        </svg>
        <div className={s.productScene}>
          <div
            className={s.navSurface}
            data-coffee-nav
            data-nav-surface="light"
            aria-hidden="true"
          />
          <div className={s.art} data-art>
            <Image
              src="/images/tentang-kopi-splash.png"
              alt="Cup es kopi Tentang Kopi dengan percikan kopi"
              fill
              sizes="(max-width:767px) 100vw, 65vw"
              className={s.cup}
              data-cup
            />
            {Array.from({ length: 6 }, (_, i) => (
              <i
                key={i}
                className={s.spray}
                data-spray
                aria-hidden="true"
                style={{
                  width: 8 + (i % 3) * 3,
                  height: 12 + (i % 3) * 5,
                  rotate: `${i * 37}deg`,
                }}
              />
            ))}
          </div>
          <div className={s.copy} data-copy>
            <span id="tentang-kopi" className={s.anchor} aria-hidden="true" />
            <p className={s.label}>TENTANG KOPI</p>
            <h2 id="coffee-title">
              Rasa yang
              <br />
              menggerakkan
              <br />
              <em>cerita</em>
            </h2>
            <p>
              Lebih dari secangkir kopi. Ada waktu untuk diri sendiri,
              percakapan yang hangat, dan pertemuan yang ingin diulang.
            </p>
            <Link href="#rasa">Temukan pilihan rasa ↓</Link>
          </div>
          <p className={s.corner} data-corner>
            KOPI, PERTEMUAN,
            <br />
            DAN PERCAKAPAN.
          </p>
        </div>
      </div>
    </section>
  );
}
