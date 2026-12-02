"use client";

import { useEffect } from "react";

/**
 * Konstanta waktu (detik) peluncuran scroll. Posisi halaman mengejar target
 * secara eksponensial, jadi satu putaran roda mouse menjadi gerak meluncur.
 */
const TAU = 0.13;

/** Elemen yang bisa digulir sendiri (mis. drawer menu) dibiarkan native. */
function insideScroller(target: EventTarget | null, dy: number) {
  let el = target instanceof Element ? target : null;
  while (el && el !== document.body && el !== document.documentElement) {
    const style = getComputedStyle(el);
    if (
      /(auto|scroll)/.test(style.overflowY) &&
      el.scrollHeight > el.clientHeight
    ) {
      const atTop = el.scrollTop <= 0;
      const atEnd = el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
      if ((dy < 0 && !atTop) || (dy > 0 && !atEnd)) return true;
    }
    el = el.parentElement;
  }
  return false;
}

/**
 * Smooth scroll ringan untuk roda mouse/touchpad di halaman ini. Halaman tetap
 * memakai scroll asli browser (window.scrollTo), sehingga position: sticky,
 * IntersectionObserver, dan GSAP ScrollTrigger tetap bekerja seperti biasa.
 * Keyboard, scrollbar, sentuhan, dan tautan anchor tidak diubah.
 */
export function SmoothScroll() {
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const fine = window.matchMedia("(pointer: fine)");
    let target = window.scrollY;
    let current = window.scrollY;
    let frame = 0;
    let last = 0;
    let ours = false;

    const max = () =>
      document.documentElement.scrollHeight - window.innerHeight;

    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
    };

    const tick = (now: number) => {
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
      last = now;
      current += (target - current) * (1 - Math.exp(-dt / TAU));
      if (Math.abs(target - current) < 0.5) current = target;
      ours = true;
      window.scrollTo({ top: current, behavior: "instant" });
      if (current !== target) frame = requestAnimationFrame(tick);
      else stop();
    };

    const onWheel = (event: WheelEvent) => {
      if (
        reduced.matches ||
        !fine.matches ||
        event.defaultPrevented ||
        event.ctrlKey ||
        event.shiftKey ||
        Math.abs(event.deltaX) > Math.abs(event.deltaY) ||
        document.documentElement.style.overflow === "hidden" ||
        insideScroller(event.target, event.deltaY)
      ) {
        return;
      }
      event.preventDefault();
      if (!frame) {
        target = current = window.scrollY;
      }
      const unit =
        event.deltaMode === 1
          ? 16
          : event.deltaMode === 2
            ? window.innerHeight
            : 1;
      target = Math.min(max(), Math.max(0, target + event.deltaY * unit));
      if (!frame) frame = requestAnimationFrame(tick);
    };

    // Scroll dari sumber lain (keyboard, scrollbar, anchor): ikuti posisinya.
    const onScroll = () => {
      if (ours) {
        ours = false;
        return;
      }
      if (!frame) target = current = window.scrollY;
    };
    // Sentuhan, klik, atau tombol memutus luncuran yang sedang berjalan.
    const interrupt = () => {
      if (frame) {
        stop();
        target = current = window.scrollY;
      }
    };

    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointerdown", interrupt);
    window.addEventListener("keydown", interrupt);
    window.addEventListener("touchstart", interrupt, { passive: true });
    return () => {
      stop();
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointerdown", interrupt);
      window.removeEventListener("keydown", interrupt);
      window.removeEventListener("touchstart", interrupt);
    };
  }, []);
  return null;
}
