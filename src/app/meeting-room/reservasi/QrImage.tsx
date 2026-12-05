"use client";

import { useEffect, useState } from "react";
import s from "./reservasi.module.css";

// QrImage merender payload apa adanya dengan encoder lokal dan quiet zone.
// Tidak ada logo atau warna tambahan di atas kode.
export function QrImage({
  value,
  alt,
  size = 280,
}: {
  value: string;
  alt: string;
  size?: number;
}) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    import("qrcode")
      .then((QR) =>
        QR.toDataURL(value, {
          margin: 2,
          width: size,
          errorCorrectionLevel: "M",
        }),
      )
      .then((url) => {
        if (!cancelled) setSrc(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [value, size]);

  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} width={size} height={size} />
  ) : (
    <div className={s.qrSkeleton} aria-hidden="true" />
  );
}
