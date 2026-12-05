"use client";

import type { ReactNode } from "react";
import { useEffect, useLayoutEffect, useRef } from "react";

type ScrollRevealProps = {
  children: ReactNode;
  className?: string;
  threshold?: number;
  rootMargin?: string;
};

type RevealContext = {
  mobile: boolean;
  cancelled: boolean;
  animations: Set<Animation>;
};

const EASE = "cubic-bezier(0.16, 1, 0.3, 1)";
const MOBILE_QUERY = "(max-width: 767px)";
const MOBILE_STAGGER = 0.08;
const DEFAULT_STAGGER = 0.12;
const MOBILE_DISTANCE = 24;
const FADE_DISTANCE = 32;
const SOFT_DISTANCE = 20;
const IMAGE_SCALE_DURATION = 1.6;

// useLayoutEffect tidak berjalan di server. Di client efek ini dipakai agar
// keadaan awal reveal sudah terpasang sebelum frame pertama setelah hidrasi.
const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

function kindOf(el: HTMLElement) {
  return el.dataset.reveal || "fade-up";
}

function numberData(el: HTMLElement, key: string): number | null {
  const raw = el.dataset[key];
  if (raw === undefined || raw === "") return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

function stepOf(el: HTMLElement) {
  const own = numberData(el, "revealStep");
  if (own !== null) return own;
  const group = el.parentElement?.closest<HTMLElement>("[data-reveal-step]");
  return (group && numberData(group, "revealStep")) ?? DEFAULT_STAGGER;
}

function cssVarOrder(el: HTMLElement): number | null {
  const raw =
    el.style.getPropertyValue("--i").trim() ||
    (typeof window !== "undefined"
      ? getComputedStyle(el).getPropertyValue("--i").trim()
      : "");
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

function delayOf(el: HTMLElement, mobile: boolean) {
  const cssOrder = cssVarOrder(el);
  if (cssOrder !== null) {
    const step = mobile ? MOBILE_STAGGER : stepOf(el);
    return Math.max(0, cssOrder) * step;
  }
  const order = numberData(el, "revealOrder");
  if (order !== null) {
    const step = mobile ? MOBILE_STAGGER : stepOf(el);
    return Math.max(0, order) * step;
  }
  return Math.max(0, numberData(el, "revealDelay") ?? 0);
}

function durationOf(el: HTMLElement) {
  const override = numberData(el, "revealDuration");
  if (override !== null) return override;
  switch (kindOf(el)) {
    case "mask":
      return 1.1;
    case "curtain":
      return 1.2;
    case "fade-up-soft":
      return 0.8;
    default:
      return 1;
  }
}

function distanceOf(el: HTMLElement, mobile: boolean) {
  const override = numberData(el, "revealDistance");
  if (override !== null) return override;
  if (mobile) return MOBILE_DISTANCE;
  if (kindOf(el) === "rise") return 40;
  return kindOf(el) === "fade-up-soft" ? SOFT_DISTANCE : FADE_DISTANCE;
}

function reducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function revealBottomBoundary(rootMargin: string) {
  const parts = rootMargin.trim().split(/\s+/);
  const bottom = parts[2] ?? "0px";
  if (bottom.endsWith("%")) {
    return window.innerHeight * (1 + Number.parseFloat(bottom) / 100);
  }
  return window.innerHeight + Number.parseFloat(bottom || "0");
}

function inView(el: HTMLElement, rootMargin: string) {
  const rect = el.getBoundingClientRect();
  return rect.bottom > 0 && rect.top < revealBottomBoundary(rootMargin);
}

function reset(el: HTMLElement) {
  el.style.removeProperty("opacity");
  el.style.removeProperty("transform");
  el.style.removeProperty("clip-path");
  el.style.removeProperty("will-change");

  const kind = kindOf(el);
  if (kind === "mask") {
    const inner = el.firstElementChild as HTMLElement | null;
    inner?.style.removeProperty("transform");
    inner?.style.removeProperty("will-change");
  }
  if (kind === "curtain") {
    el.querySelectorAll<HTMLElement>("img").forEach((img) => {
      img.style.removeProperty("transform");
      img.style.removeProperty("will-change");
    });
  }
}

function hide(el: HTMLElement, mobile: boolean) {
  const kind = kindOf(el);

  if (kind === "mask") {
    const inner = el.firstElementChild as HTMLElement | null;
    if (!inner) return;
    inner.style.transform = "translateY(130%)";
    inner.style.willChange = "transform";
    return;
  }

  if (kind === "curtain") {
    el.style.clipPath = "inset(100% 0 0 0)";
    el.style.willChange = "clip-path";
    el.querySelectorAll<HTMLElement>("img").forEach((img) => {
      img.style.transform = "scale(1.3)";
      img.style.willChange = "transform";
    });
    return;
  }

  el.style.opacity = "0";
  el.style.transform = `translateY(${distanceOf(el, mobile)}px)`;
  el.style.willChange = "opacity, transform";
}

function waitForImage(img: HTMLImageElement) {
  return new Promise<void>((resolve) => {
    let settled = false;
    let timer = 0;

    const finish = () => {
      if (settled) return;
      settled = true;
      img.removeEventListener("load", finish);
      img.removeEventListener("error", finish);
      if (timer) window.clearTimeout(timer);
      resolve();
    };

    if (img.complete) {
      finish();
    } else {
      img.addEventListener("load", finish, { once: true });
      img.addEventListener("error", finish, { once: true });
      // Jangan menahan reveal terlalu lama jika jaringan lambat.
      timer = window.setTimeout(finish, 1500);
    }
  }).then(async () => {
    if (typeof img.decode !== "function") return;
    try {
      await Promise.race([
        img.decode().catch(() => undefined),
        new Promise<void>((resolve) => window.setTimeout(resolve, 500)),
      ]);
    } catch {
      // Gambar yang gagal decode tetap boleh direveal.
    }
  });
}

async function decodeImages(el: HTMLElement) {
  const images = Array.from(el.querySelectorAll<HTMLImageElement>("img"));
  if (!images.length) return;
  await Promise.all(images.map(waitForImage));
}

function run(el: HTMLElement, ctx: RevealContext) {
  if (ctx.cancelled) return;

  const kind = kindOf(el);
  const delay = delayOf(el, ctx.mobile) * 1000;
  const duration = durationOf(el) * 1000;
  const animations: Animation[] = [];

  if (kind === "mask") {
    const inner = el.firstElementChild as HTMLElement | null;
    if (!inner || typeof inner.animate !== "function") {
      reset(el);
      return;
    }
    animations.push(
      inner.animate(
        [{ transform: "translateY(130%)" }, { transform: "translateY(0)" }],
        { duration, delay, easing: EASE, fill: "forwards" },
      ),
    );
  } else if (kind === "curtain") {
    if (typeof el.animate !== "function") {
      reset(el);
      return;
    }
    try {
      animations.push(
        el.animate(
          [
            { clipPath: "inset(100% 0 0 0)" },
            { clipPath: "inset(0 0 0 0)" },
          ],
          { duration, delay, easing: EASE, fill: "forwards" },
        ),
      );
    } catch (error) {
      console.error("ScrollReveal curtain animation gagal", error);
      reset(el);
      return;
    }
    const img = el.querySelector<HTMLElement>("img");
    if (img && typeof img.animate === "function") {
      animations.push(
        img.animate([{ transform: "scale(1.3)" }, { transform: "scale(1)" }], {
          duration: IMAGE_SCALE_DURATION * 1000,
          delay,
          easing: EASE,
          fill: "forwards",
        }),
      );
    }
  } else {
    if (typeof el.animate !== "function") {
      reset(el);
      return;
    }
    const distance = distanceOf(el, ctx.mobile);
    animations.push(
      el.animate(
        [
          { opacity: 0, transform: `translateY(${distance}px)` },
          { opacity: 1, transform: "translateY(0)" },
        ],
        { duration, delay, easing: EASE, fill: "forwards" },
      ),
    );
  }

  animations.forEach((animation) => ctx.animations.add(animation));
  Promise.all(animations.map((animation) => animation.finished))
    .then(() => {
      animations.forEach((animation) => ctx.animations.delete(animation));
      if (ctx.cancelled) return;
      reset(el);
      animations.forEach((animation) => animation.cancel());
    })
    .catch(() => {
      animations.forEach((animation) => ctx.animations.delete(animation));
    });
}

/**
 * Reveal scroll untuk section Tentang Kopi.
 *
 * Keadaan awal hanya dipasang lewat JavaScript. Jika JS gagal, elemen tetap
 * terlihat. Animasi memakai Web Animations API agar transition hover pada
 * gambar/panah tidak ikut terkena delay stagger.
 */
export function ScrollReveal({
  children,
  className,
  threshold = 0.2,
  rootMargin = "0px",
}: ScrollRevealProps) {
  const root = useRef<HTMLDivElement>(null);

  useIsomorphicLayoutEffect(() => {
    const node = root.current;
    if (!node) return;

    const items = Array.from(
      node.querySelectorAll<HTMLElement>("[data-reveal]"),
    );
    if (!items.length) return;

    if (reducedMotion() || !("IntersectionObserver" in window)) {
      items.forEach(reset);
      return;
    }

    const ctx: RevealContext = {
      mobile: window.matchMedia(MOBILE_QUERY).matches,
      cancelled: false,
      animations: new Set(),
    };

    const observedToElements = new Map<HTMLElement, HTMLElement[]>();

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const observed = entry.target as HTMLElement;
          const elements = observedToElements.get(observed) ?? [observed];
          observedToElements.delete(observed);
          observer.unobserve(observed);
          elements.forEach((el) => {
            void decodeImages(el)
              .catch(() => undefined)
              .then(() => {
                if (ctx.cancelled) return;
                try {
                  run(el, ctx);
                } catch (error) {
                  console.error("ScrollReveal run gagal", error);
                  reset(el);
                }
              });
          });
        });
      },
      { threshold, rootMargin },
    );

    items.forEach((el) => {
      // Elemen yang sudah terlihat saat hidrasi dibiarkan tampil tanpa animasi
      // agar tidak berkedip (mis. saat halaman dibuka lewat anchor).
      if (inView(el, rootMargin)) {
        reset(el);
        return;
      }
      hide(el, ctx.mobile);
      // Curtain memakai clip-path pada elemen yang sama. Pada beberapa browser
      // clip-path pada target dapat membuat area intersection terbaca nol,
      // sehingga observer tidak pernah fire. Trigger dari parent yang tidak
      // ter-clip, tetapi animasi tetap pada elemen curtain-nya.
      // Untuk galeri, satu grup (container dengan data-reveal-step) dipicu
      // sekaligus agar foto tidak muncul tidak berurutan.
      const groupContainer =
        kindOf(el) === "rise" || kindOf(el) === "curtain"
          ? el.closest<HTMLElement>("[data-reveal-step]")
          : null;
      const observed =
        groupContainer ??
        (kindOf(el) === "curtain" && el.parentElement
          ? el.parentElement
          : el);
      const list = observedToElements.get(observed) ?? [];
      if (!list.includes(el)) list.push(el);
      observedToElements.set(observed, list);
      observer.observe(observed);
    });

    return () => {
      ctx.cancelled = true;
      observer.disconnect();
      observedToElements.clear();
      ctx.animations.forEach((animation) => animation.cancel());
      ctx.animations.clear();
      items.forEach(reset);
    };
  }, []);

  return (
    <div ref={root} className={className}>
      {children}
    </div>
  );
}
