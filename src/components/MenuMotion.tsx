"use client";

import { useEffect } from "react";
import { startMenuMotion } from "./menu-motion";

/**
 * Memasang gerak scroll halaman /menu pada `<main>`; tidak merender apa pun.
 * Dipasang ulang bila preferensi reduced motion berubah saat halaman terbuka.
 */
export function MenuMotion() {
  useEffect(() => {
    const root = document.getElementById("main");
    if (!root) return;
    const preference = window.matchMedia(
      "(prefers-reduced-motion: no-preference)",
    );
    let stop = startMenuMotion(root);
    const restart = () => {
      stop();
      stop = startMenuMotion(root);
    };
    preference.addEventListener("change", restart);
    return () => {
      preference.removeEventListener("change", restart);
      stop();
    };
  }, []);
  return null;
}
