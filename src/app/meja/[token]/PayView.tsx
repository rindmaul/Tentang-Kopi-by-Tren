"use client";

import { useEffect, useState } from "react";
import { CopyIcon, DownloadSimpleIcon, InfoIcon } from "@phosphor-icons/react";
import { QrCode, downloadQr } from "@/components/QrCode";
import { rupiah } from "@/content/format";
import type { TableOrder } from "@/lib/api-types";
import { paymentMissing, wasClaimed } from "@/lib/order-status";
import { AppBar } from "./parts";
import s from "./meja.module.css";

const clock = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  hour: "2-digit",
  minute: "2-digit",
});

/** Tombol salin nominal; e-wallet umumnya menerima tempel di kolom jumlah. */
function CopyAmount({ amount }: { amount: number }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (state === "idle") return;
    const timer = setTimeout(() => setState("idle"), 2500);
    return () => clearTimeout(timer);
  }, [state]);

  return (
    <>
      <button
        type="button"
        className={s.copy}
        onClick={() => {
          const text = String(amount);
          if (!navigator.clipboard?.writeText) {
            setState("failed");
            return;
          }
          navigator.clipboard.writeText(text).then(
            () => setState("copied"),
            () => setState("failed"),
          );
        }}
      >
        <CopyIcon size={18} aria-hidden="true" />
        Salin angka
      </button>
      <span className={s.copied} role="status">
        {state === "copied"
          ? `Angka ${amount} disalin`
          : state === "failed"
            ? `Ketik manual: ${amount}`
            : ""}
      </span>
    </>
  );
}

export function PayView({
  order,
  busy,
  onBack,
  onMenu,
  onClaim,
  onStatus,
  onCancel,
}: {
  order: TableOrder | undefined;
  busy: boolean;
  /** Kembali tanpa membatalkan: pelanggan mungkin sudah membayar. */
  onBack: () => void;
  onMenu: () => void;
  onClaim: (order: TableOrder) => void;
  onStatus: () => void;
  onCancel: (order: TableOrder, toCashier: boolean) => void;
}) {
  const [saveFailed, setSaveFailed] = useState(false);
  const payment = order?.payment;

  if (!order || !payment) {
    return (
      <>
        <AppBar
          title="Bayar dengan QRIS"
          kicker="Pembayaran"
          onBack={onMenu}
          backLabel="Kembali ke menu"
        />
        <div className={s.empty}>
          <h2>Tidak ada pembayaran</h2>
          <p>Tidak ada pesanan QRIS yang menunggu dibayar dari HP ini.</p>
          <button type="button" className={s.primary} onClick={onStatus}>
            Lihat status pesanan
          </button>
        </div>
      </>
    );
  }

  const amount = rupiah(order.total);
  const claimed = wasClaimed(order);
  const missing = paymentMissing(order);
  const waiting = order.status === "awaiting_payment";
  const merchant = payment.merchantName || "kafe";

  let notice: { title: string; body: string } | null = null;
  if (order.status === "payment_review")
    notice = {
      title: "Pembayaranmu sedang dicek kasir",
      body: `Kasir mencocokkan ${amount} dengan uang yang masuk. Jangan bayar ulang.`,
    };
  else if (order.timeline.paidAt)
    notice = {
      title: "Pembayaran diterima",
      body: "Pesananmu sudah masuk ke barista.",
    };
  else if (!waiting)
    notice = {
      title:
        order.status === "expired" ? "Waktu bayar habis" : "Pesanan dibatalkan",
      body: claimed
        ? `Kalau kamu sudah membayar, tunjukkan nomor ${order.displayNo} ke kasir.`
        : "Pesanan ini tidak dikirim ke barista. Isi pesananmu masih tersimpan.",
    };

  return (
    <>
      <AppBar
        title="Bayar dengan QRIS"
        kicker={`Pesanan ${order.displayNo} · ${order.table.label}`}
        onBack={onBack}
        backLabel="Kembali ke pesanan"
      />
      {notice ? (
        <div className={s.pay}>
          <div className={s.notice} role="status">
            <strong>{notice.title}</strong>
            <span>{notice.body}</span>
            <button type="button" className={s.primary} onClick={onStatus}>
              Lihat status
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className={s.pay}>
            {missing && (
              <div className={s.missing} role="alert">
                <strong>Kasir belum menemukan {amount}</strong>
                Cek riwayat di e-wallet-mu. Kalau belum terbayar, bayar lagi
                lewat QRIS di bawah. Kalau nominalnya kurang atau mau bayar
                tunai, tunjukkan nomor {order.displayNo} ke kasir.
              </div>
            )}

            <div className={s.payAmount}>
              <span>Ketik nominal ini, persis</span>
              <strong>{amount}</strong>
              <CopyAmount amount={order.total} />
            </div>

            {payment.qrContent ? (
              <>
                <figure className={s.qris}>
                  <figcaption>
                    <b>QRIS</b>
                    <span>{merchant}</span>
                  </figcaption>
                  <QrCode
                    className={s.qrImage}
                    value={payment.qrContent}
                    alt={`QRIS ${merchant}`}
                  />
                  <p>QRIS yang sama dengan di kasir.</p>
                </figure>
                <button
                  type="button"
                  className={s.secondary}
                  onClick={() => {
                    setSaveFailed(false);
                    downloadQr(
                      payment.qrContent ?? "",
                      `qris-pesanan-${order.displayNo}.png`,
                    ).catch(() => setSaveFailed(true));
                  }}
                >
                  <DownloadSimpleIcon size={20} aria-hidden="true" />
                  Simpan gambar QRIS
                </button>
                {saveFailed && (
                  <p className={s.problem} role="alert">
                    Gambar belum bisa disimpan. Ambil tangkapan layar saja.
                  </p>
                )}
                <ol className={s.payHow}>
                  <li>Simpan gambar QRIS di atas.</li>
                  <li>
                    Buka e-wallet atau m-banking, pilih Scan, lalu ambil QRIS
                    dari galeri.
                  </li>
                  <li>
                    Pastikan penerimanya <b>{merchant}</b>, lalu ketik{" "}
                    <b>{amount}</b>.
                  </li>
                  <li>
                    Kembali ke sini dan tekan <b>Saya sudah bayar</b>.
                  </li>
                </ol>
              </>
            ) : (
              <p className={s.missing} role="alert">
                <strong>QRIS sedang tidak tersedia</strong>
                Tunjukkan nomor {order.displayNo} ke kasir untuk membayar.
              </p>
            )}

            <p className={s.payNote}>
              <InfoIcon size={20} aria-hidden="true" />
              <span>
                Pesananmu dibuat setelah kasir melihat uangnya masuk. Kamu tidak
                perlu mengirim screenshot.
                {payment.expiresAt &&
                  ` Bayar sebelum pukul ${clock.format(new Date(payment.expiresAt))}; setelah itu pesanan batal sendiri.`}
              </span>
            </p>

            {!claimed && (
              <div className={s.payActions}>
                <button
                  type="button"
                  className={s.textButton}
                  disabled={busy}
                  onClick={() => onCancel(order, true)}
                >
                  Ganti ke bayar di kasir
                </button>
                <button
                  type="button"
                  className={s.textButton}
                  disabled={busy}
                  onClick={() => onCancel(order, false)}
                >
                  Batalkan pesanan
                </button>
              </div>
            )}
          </div>
          {payment.qrContent && (
            <div className={s.bottomBar}>
              <button
                type="button"
                className={s.primary}
                disabled={busy}
                onClick={() => onClaim(order)}
              >
                {busy
                  ? "Mengirim…"
                  : missing
                    ? "Sudah bayar, cek lagi"
                    : "Saya sudah bayar"}
              </button>
            </div>
          )}
        </>
      )}
    </>
  );
}
