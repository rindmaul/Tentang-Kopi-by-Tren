"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import type { TrenViewer } from "./tren-viewer";
import s from "../app/tren-chapter.module.css";

const products = [
  {
    name: "TREN LITE",
    accent: "Biru",
    poster: "/images/tren-3d/lite-poster.png",
    copy: "Ringkas untuk mobilitas sehari-hari. Satu perangkat untuk koneksi yang ikut bergerak bersama ritmemu.",
  },
  {
    name: "TREN MOBILE",
    accent: "Kuning",
    poster: "/images/tren-3d/mobile-poster.png",
    copy: "Perangkat mobile dengan layar konektivitas TREN, dibuat untuk tetap dekat saat perjalanan dan aktivitas berpindah.",
  },
  {
    name: "TREN HOME",
    accent: "Hijau",
    poster: "/images/tren-3d/router-poster.png",
    copy: "Internet rumah yang praktis. Tinggal hubungkan, lalu nikmati koneksi untuk perangkat di ruang yang sama.",
  },
];

export function TrenProduct() {
  const [selected, setSelected] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const host = useRef<HTMLDivElement>(null);
  const viewer = useRef<TrenViewer | null>(null);
  const current = useRef(0);
  useEffect(() => {
    let disposed = false;
    const observer = new IntersectionObserver(
      async ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        try {
          const { createTrenViewer } = await import("./tren-viewer");
          if (!disposed && host.current)
            viewer.current = createTrenViewer(
              host.current,
              current.current,
              (next) => {
                if (!disposed) setStatus(next);
              },
              (index) => {
                if (!disposed) setSelected(index);
              },
            );
        } catch {
          if (!disposed && host.current) {
            host.current.dataset.ready = "false";
            setStatus("error");
          }
        }
      },
      { rootMargin: "350px" },
    );
    if (host.current) observer.observe(host.current);
    return () => {
      disposed = true;
      observer.disconnect();
      viewer.current?.dispose();
      viewer.current = null;
    };
  }, []);
  const choose = (index: number) => {
    current.current = index;
    if (viewer.current) viewer.current.select(index);
    else setSelected(index);
  };
  const product = products[selected];
  return (
    <section id="produk-tren" className={s.product} aria-label="Produk TREN">
      <div className={s.productStage}>
        <div className={s.viewerShell}>
          <div
            ref={host}
            className={s.model}
            tabIndex={0}
            role="group"
            aria-label={`Model 3D ${product.name} ${product.accent}`}
            aria-describedby="model-help"
            aria-busy={status === "loading"}
          >
            <Image
              className={s.poster}
              src={product.poster}
              alt=""
              fill
              sizes="(max-width: 767px) 100vw, 55vw"
            />
            {status === "error" && (
              <div className={s.fallback} role="status">
                <strong>{product.name}</strong>
                <span>
                  Model 3D belum tersedia. Gambar produk tetap ditampilkan.
                </span>
              </div>
            )}
          </div>
          <div className={s.viewerControls}>
            <p id="model-help">
              Geser mendatar untuk memutar. Gunakan tombol panah saat model
              dipilih, atau Home untuk reset.
            </p>
            <div className={s.viewButtons}>
              <button
                disabled={status !== "ready"}
                onClick={() => viewer.current?.view("front")}
              >
                Depan
              </button>
              <button
                disabled={status !== "ready"}
                onClick={() => viewer.current?.view("back")}
              >
                Belakang
              </button>
              <button
                disabled={status !== "ready"}
                onClick={() => viewer.current?.reset()}
              >
                Reset
              </button>
            </div>
          </div>
        </div>
        <div className={s.productCopy}>
          <p className={s.label}>PRODUK TREN</p>
          <h2>
            Koneksi, sesuai
            <br />
            keseharianmu.
          </h2>
          <div className={s.selectors} aria-label="Pilih produk">
            {products.map((item, index) => (
              <button
                key={item.name}
                aria-pressed={selected === index}
                onClick={() => choose(index)}
              >
                {item.name}
              </button>
            ))}
          </div>
          <div className={s.selectedProduct} aria-live="polite">
            <p className={s.productColor}>{product.accent}</p>
            <h3>{product.name}</h3>
            <p>{product.copy}</p>
          </div>
          <a href="https://trenworld.com/">Detail produk resmi ↗</a>
        </div>
      </div>
    </section>
  );
}
