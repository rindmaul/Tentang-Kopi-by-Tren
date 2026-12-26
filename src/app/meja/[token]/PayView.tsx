"use client";

import { useEffect, useState } from "react";
import {
  ArrowRightIcon,
  CopyIcon,
  DownloadSimpleIcon,
  InfoIcon,
  TimerIcon,
} from "@phosphor-icons/react";
import { QrCode, downloadQr } from "@/components/QrCode";
import { rupiah } from "@/content/format";
import type { TableOrder, TableOrderPayment } from "@/lib/api-types";
import {
  canCancel,
  dokuPhase,
  isDokuPayment,
  paymentCheckoutUrl,
  paymentMissing,
  wasClaimed,
  type DokuPaymentPhase,
} from "@/lib/order-status";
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

const formatRemaining = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/**
 * Sisa waktu pembayaran dihitung dari jam server (order.serverTime), bukan jam
 * browser, supaya hitungan tetap benar walau jam HP meleset. Polling
 * memperbarui order sehingga selisihnya ikut terkoreksi.
 */
function usePaymentRemaining(
  expiresAt: string | undefined,
  serverTime: string | undefined,
  active: boolean,
) {
  const [remaining, setRemaining] = useState<number | null>(null);

  useEffect(() => {
    if (!expiresAt || !serverTime) {
      const clear = setTimeout(() => setRemaining(null), 0);
      return () => clearTimeout(clear);
    }
    const deadline = Date.parse(expiresAt);
    const serverNow = Date.parse(serverTime);
    if (Number.isNaN(deadline) || Number.isNaN(serverNow)) {
      const clear = setTimeout(() => setRemaining(null), 0);
      return () => clearTimeout(clear);
    }
    const offset = serverNow - Date.now();
    const tick = () =>
      setRemaining(
        Math.max(0, Math.ceil((deadline - (Date.now() + offset)) / 1000)),
      );
    const initial = setTimeout(tick, 0);
    if (!active)
      return () => {
        clearTimeout(initial);
      };
    const timer = setInterval(tick, 1000);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
    };
  }, [expiresAt, serverTime, active]);

  return remaining;
}

/**
 * Pembayaran QRIS DOKU Checkout: tidak ada QR gambar, salin nominal, atau
 * tombol "Saya sudah bayar". Pelanggan membuka halaman DOKU bila checkoutUrl
 * sudah ada, atau memeriksa status saat halaman masih disiapkan (mode mock).
 */
function DokuPayment({
  order,
  payment,
  busy,
  onRefresh,
  onCancel,
}: {
  order: TableOrder;
  payment: TableOrderPayment;
  busy: boolean;
  onRefresh: (order: TableOrder) => Promise<void>;
  onCancel: (order: TableOrder, toCashier: boolean) => void;
}) {
  const [checking, setChecking] = useState(false);
  const phase: DokuPaymentPhase = dokuPhase(order) ?? "pending";
  const waiting = order.status === "awaiting_payment";
  const remaining = usePaymentRemaining(
    waiting ? payment.expiresAt : undefined,
    order.serverTime,
    waiting,
  );
  const expired = remaining !== null && remaining === 0;
  const checkoutUrl = paymentCheckoutUrl(order);
  const openCheckout = !expired ? checkoutUrl : undefined;
  const amount = rupiah(order.total);
  const cancelable = canCancel(order);

  async function check() {
    setChecking(true);
    try {
      await onRefresh(order);
    } finally {
      setChecking(false);
    }
  }

  const checkButton = (primary: boolean) => (
    <button
      type="button"
      className={primary ? s.primary : s.secondary}
      disabled={checking || busy}
      onClick={check}
    >
      {checking ? "Memeriksa…" : "Periksa status pembayaran"}
    </button>
  );

  let body: React.ReactNode;
  if (
    expired ||
    phase === "failed" ||
    phase === "expired" ||
    phase === "closed"
  ) {
    const title =
      phase === "failed"
        ? "Pembayaran QRIS gagal"
        : phase === "closed"
          ? "Pembayaran QRIS ditutup"
          : "Waktu pembayaran QRIS habis";
    const message =
      phase === "failed"
        ? "Halaman pembayaran QRIS belum berhasil dibuat. Periksa status pembayaran, atau ganti ke bayar di kasir."
        : phase === "closed"
          ? "Pesanan ini tidak dikirim ke barista. Isi pesananmu masih tersimpan."
          : "Pesanan ini tidak dikirim ke barista. Periksa status pembayaran untuk memastikan.";
    body = (
      <>
        <div className={s.missing} role="alert">
          <strong>{title}</strong>
          {message}
        </div>
        {checkButton(false)}
      </>
    );
  } else if (phase === "unknown") {
    body = (
      <>
        <div className={s.cashier} role="status">
          <strong>Status pembayaran belum pasti</strong>
          Kami sedang memastikan pembayaranmu ke penyedia QRIS. Jangan bayar
          ulang.
        </div>
        {checkButton(true)}
      </>
    );
  } else if (phase === "pending" && openCheckout) {
    body = (
      <>
        <a
          className={s.primary}
          href={openCheckout}
          aria-describedby="doku-checkout-note"
        >
          <ArrowRightIcon size={18} aria-hidden="true" />
          Buka halaman pembayaran QRIS
        </a>
        <p id="doku-checkout-note" className={s.payHint}>
          Halaman pembayaran QRIS DOKU terbuka di tab ini. Setelah membayar,
          kamu kembali ke halaman ini dan statusnya diperbarui otomatis.
        </p>
        {checkButton(false)}
      </>
    );
  } else if (phase === "paid") {
    body = (
      <>
        <div className={s.cashier} role="status">
          <strong>Pembayaran QRIS diterima</strong>
          Pesananmu sedang diproses.
        </div>
        {checkButton(false)}
      </>
    );
  } else {
    // preparing, atau pending tanpa checkoutUrl (mode mock/dev).
    body = (
      <>
        <div className={s.cashier} role="status">
          <strong>Menyiapkan halaman pembayaran QRIS...</strong>
          {phase === "preparing"
            ? "Halaman pembayaran sedang dibuat. Biasanya hanya butuh beberapa detik."
            : "Halaman pembayaran QRIS belum bisa dibuka. Kami akan memperbarui statusnya otomatis."}
        </div>
        {checkButton(true)}
      </>
    );
  }

  return (
    <div className={s.pay}>
      <div className={s.payAmount}>
        <span>Total bayar</span>
        <strong>{amount}</strong>
      </div>
      {remaining !== null && (
        <p
          className={s.payTimer}
          role="timer"
          data-expired={expired || undefined}
        >
          <TimerIcon size={16} aria-hidden="true" />
          {expired
            ? "Waktu pembayaran habis, memeriksa status pembayaran…"
            : `Bayar dalam ${formatRemaining(remaining)}`}
        </p>
      )}
      {body}
      <p className={s.payNote}>
        <InfoIcon size={20} aria-hidden="true" />
        <span>
          Status pembayaran diperbarui otomatis. Kamu tidak perlu mengirim
          screenshot atau menekan tombol konfirmasi.
        </span>
      </p>
      {cancelable && (
        <div className={s.payActions}>
          <button
            type="button"
            className={s.textButton}
            disabled={busy || checking}
            onClick={() => onCancel(order, true)}
          >
            Ganti ke bayar di kasir
          </button>
          <button
            type="button"
            className={s.textButton}
            disabled={busy || checking}
            onClick={() => onCancel(order, false)}
          >
            Batalkan pesanan
          </button>
        </div>
      )}
    </div>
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
  onRefresh,
}: {
  order: TableOrder | undefined;
  busy: boolean;
  /** Kembali tanpa membatalkan: pelanggan mungkin sudah membayar. */
  onBack: () => void;
  onMenu: () => void;
  onClaim: (order: TableOrder) => void;
  onStatus: () => void;
  onCancel: (order: TableOrder, toCashier: boolean) => void;
  onRefresh: (order: TableOrder) => Promise<void>;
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
  const doku = isDokuPayment(order);
  const phase = dokuPhase(order);
  const claimed = wasClaimed(order);
  const missing = paymentMissing(order);
  const waiting = order.status === "awaiting_payment";
  const merchant = payment.merchantName || "kafe";

  let notice: { title: string; body: string } | null = null;
  if (order.status === "payment_review")
    notice = {
      title: "Pembayaranmu sedang dicek kasir",
      body: doku
        ? `Pembayaran QRIS DOKU sebesar ${amount} sedang dipastikan kasir. Jangan bayar ulang.`
        : `Kasir mencocokkan ${amount} dengan uang yang masuk. Jangan bayar ulang.`,
    };
  else if (doku && (order.status === "cancelled" || order.status === "expired"))
    notice = {
      title:
        order.status === "expired" ? "Waktu bayar habis" : "Pesanan dibatalkan",
      body:
        order.timeline.paidAt || payment.state === "paid"
          ? "Pembayaran QRIS yang masuk akan ditangani kasir. Tunjukkan nomor pesanan ini ke kasir."
          : "Pesanan ini tidak dikirim ke barista. Isi pesananmu masih tersimpan.",
    };
  else if (order.timeline.paidAt || (doku && phase === "paid"))
    notice = {
      title: "Pembayaran diterima",
      body: doku
        ? "Pembayaran QRIS diterima. Pesananmu sudah masuk ke barista."
        : "Pesananmu sudah masuk ke barista.",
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
      ) : doku ? (
        <DokuPayment
          order={order}
          payment={payment}
          busy={busy}
          onRefresh={onRefresh}
          onCancel={onCancel}
        />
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
