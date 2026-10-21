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
  const [mobileColor, setMobileColor] = useState<"yellow" | "red">("red");
  const [homeColor, setHomeColor] = useState<"green" | "orange">("green");
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const host = useRef<HTMLDivElement>(null);
  const viewer = useRef<TrenViewer | null>(null);
  const current = useRef(0);
  const mobileModel = (color: "yellow" | "red") => (color === "red" ? 2 : 1);
  const homeModel = (color: "green" | "orange") => (color === "orange" ? 4 : 3);
  const modelForProduct = (index: number) => {
    if (index === 1) return mobileModel(mobileColor);
    if (index === 2) return homeModel(homeColor);
    return 0;
  };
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
                if (!disposed)
                  setSelected(
                    index === 2 ? 1 : index === 3 || index === 4 ? 2 : index,
                  );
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
    const modelIndex = modelForProduct(index);
    current.current = modelIndex;
    if (viewer.current) viewer.current.select(modelIndex);
    else setSelected(index);
  };
  const chooseMobileColor = (color: "yellow" | "red") => {
    setMobileColor(color);
    if (selected !== 1) return;
    const modelIndex = mobileModel(color);
    current.current = modelIndex;
    viewer.current?.select(modelIndex);
  };
  const chooseHomeColor = (color: "green" | "orange") => {
    setHomeColor(color);
    if (selected !== 2) return;
    const modelIndex = homeModel(color);
    current.current = modelIndex;
    viewer.current?.select(modelIndex);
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
            aria-label={`Model 3D ${product.name} ${
              selected === 1
                ? mobileColor === "red"
                  ? "Merah"
                  : "Kuning"
                : selected === 2
                  ? homeColor === "orange"
                    ? "Oranye"
                    : "Hijau"
                  : product.accent
            }`}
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
            Koneksikan sesuai
            <br />
            keseharianmu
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
            <h3>{product.name}</h3>
            <p>{product.copy}</p>
            {selected === 1 && (
              <div
                className={`${s.selectors} ${s.mobileColors}`}
                role="group"
                aria-label="Pilih warna TREN MOBILE"
              >
                <button
                  type="button"
                  aria-pressed={mobileColor === "yellow"}
                  onClick={() => chooseMobileColor("yellow")}
                >
                  Kuning
                </button>
                <button
                  type="button"
                  aria-pressed={mobileColor === "red"}
                  onClick={() => chooseMobileColor("red")}
                >
                  Merah
                </button>
              </div>
            )}
            {selected === 2 && (
              <div
                className={`${s.selectors} ${s.mobileColors}`}
                role="group"
                aria-label="Pilih warna TREN HOME"
              >
                <button
                  type="button"
                  aria-pressed={homeColor === "green"}
                  onClick={() => chooseHomeColor("green")}
                >
                  Hijau
                </button>
                <button
                  type="button"
                  aria-pressed={homeColor === "orange"}
                  onClick={() => chooseHomeColor("orange")}
                >
                  Oranye
                </button>
              </div>
            )}
          </div>
          <a href="https://trenworld.com/">Detail produk resmi ↗</a>
        </div>
      </div>
    </section>
  );
}
