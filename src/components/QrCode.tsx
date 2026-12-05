"use client";

import { useEffect, useState } from "react";

/**
 * QR sebagai SVG dari encoder lokal (tidak ada layanan luar), tajam di layar
 * maupun saat dicetak. Isi dirender apa adanya dengan quiet zone.
 */
export function QrCode({
  value,
  alt,
  className,
}: {
  value: string;
  alt: string;
  className?: string;
}) {
  const [image, setImage] = useState<{ value: string; src: string } | null>(
    null,
  );

  useEffect(() => {
    let cancelled = false;
    import("qrcode")
      .then((QR) =>
        QR.toString(value, {
          type: "svg",
          margin: 2,
          errorCorrectionLevel: "M",
        }),
      )
      .then((svg) => {
        if (cancelled) return;
        const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
        setImage({ value, src });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [value]);

  // QR lama tidak boleh tampil sesaat untuk isi yang baru.
  return image?.value === value ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img className={className} src={image.src} alt={alt} />
  ) : (
    <div className={className} data-loading="" role="img" aria-label={alt} />
  );
}

/** Menyimpan QR sebagai PNG supaya bisa dipilih dari galeri aplikasi bank. */
export async function downloadQr(value: string, filename: string) {
  const QR = await import("qrcode");
  const url = await QR.toDataURL(value, {
    margin: 3,
    width: 720,
    errorCorrectionLevel: "M",
  });
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
}
