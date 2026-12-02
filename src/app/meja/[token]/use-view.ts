"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef } from "react";

export type View = "meja" | "menu" | "pesanan" | "bayar" | "status";

const PARAM: Record<Exclude<View, "meja">, string> = {
  menu: "menu",
  pesanan: "pesanan",
  bayar: "bayar",
  status: "status",
};

const parse = (value: string | null): View =>
  value && value in PARAM ? (value as View) : "meja";

/**
 * Tampilan disimpan di ?v= supaya tombol kembali di HP berpindah antarlayar,
 * bukan keluar dari halaman. Posisi gulir menu dipulihkan saat kembali.
 */
export function useView() {
  const view = parse(useSearchParams().get("v"));
  const menuScroll = useRef(0);
  const current = useRef<View>(view);

  useEffect(() => {
    if (current.current === view) return;
    current.current = view;
    window.scrollTo({
      top: view === "menu" ? menuScroll.current : 0,
      behavior: "instant",
    });
    // Pembaca layar ikut pindah ke layar baru.
    document
      .querySelector<HTMLElement>("#main h1")
      ?.focus({ preventScroll: true });
  }, [view]);

  // Identitas tetap: dipakai sebagai dependensi efek pemuatan data.
  const go = useCallback((next: View, options: { replace?: boolean } = {}) => {
    if (next === current.current) return;
    if (current.current === "menu") menuScroll.current = window.scrollY;
    const url =
      next === "meja"
        ? window.location.pathname
        : `${window.location.pathname}?v=${PARAM[next]}`;
    if (options.replace) window.history.replaceState(null, "", url);
    else window.history.pushState(null, "", url);
  }, []);

  return { view, go };
}
