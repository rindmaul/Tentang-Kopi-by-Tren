"use client";

import { useState } from "react";
import { CaretRightIcon, CheckIcon, PlusIcon } from "@phosphor-icons/react";
import { rupiah } from "@/content/format";
import type { TableOrder } from "@/lib/api-types";
import {
  canCancel,
  dokuPhase,
  isDokuPayment,
  needsPayment,
  orderLabel,
  paymentCheckoutUrl,
  paymentMissing,
  statusHeadline,
  timeline,
  wasClaimed,
} from "@/lib/order-status";
import { AppBar, OrderLines } from "./parts";
import s from "./meja.module.css";

const time = (iso?: string) =>
  iso
    ? new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(iso))
    : "";

const itemCount = (order: TableOrder) =>
  order.lines.reduce((sum, line) => sum + line.quantity, 0);

function PaymentChip({ order }: { order: TableOrder }) {
  const via = order.paymentMethod === "qris" ? "QRIS" : "Kasir";
  // Pembayaran DOKU yang masuk terlambat juga mengisi paidAt, tetapi statusnya
  // masih payment_review: tunjukkan "Dicek kasir", bukan "Lunas".
  if (order.status === "payment_review")
    return <span className={s.chip}>Dicek kasir · {via}</span>;
  if (order.timeline.paidAt)
    return (
      <span className={s.chip} data-tone="ok">
        Lunas · {via}
      </span>
    );
  if (paymentMissing(order))
    return (
      <span className={s.chip} data-tone="error">
        Belum ditemukan · {via}
      </span>
    );
  if (isDokuPayment(order) && order.status === "awaiting_payment") {
    const phase = dokuPhase(order);
    if (phase === "failed" || phase === "expired" || phase === "closed")
      return (
        <span className={s.chip} data-tone="error">
          {phase === "failed" ? "Pembayaran gagal" : "Waktu habis"} · {via}
        </span>
      );
    if (phase === "unknown")
      return <span className={s.chip}>Status dicek · {via}</span>;
    if (phase === "paid")
      return <span className={s.chip}>Pembayaran diterima · {via}</span>;
  }
  if (["awaiting_cashier", "awaiting_payment"].includes(order.status))
    return <span className={s.chip}>Belum bayar · {via}</span>;
  return null;
}

/** Keadaan pembayaran QRIS DOKU yang belum lunas di halaman status. */
function DokuStatusNotice({
  order,
  checking,
  onPay,
  onCheck,
}: {
  order: TableOrder;
  checking: boolean;
  onPay: () => void;
  onCheck: () => void;
}) {
  const phase = dokuPhase(order);
  const amount = rupiah(order.total);
  const checkoutUrl = paymentCheckoutUrl(order);

  const checkButton = (primary: boolean) => (
    <button
      type="button"
      className={primary ? s.primary : s.secondary}
      disabled={checking}
      onClick={onCheck}
    >
      {checking ? "Memeriksa…" : "Periksa status pembayaran"}
    </button>
  );

  if (phase === "failed")
    return (
      <div className={s.missing} role="alert">
        <strong>Pembayaran QRIS gagal</strong>
        Halaman pembayaran QRIS belum berhasil dibuat. Coba periksa status, atau
        lanjutkan untuk ganti ke bayar di kasir.
        <div className={s.statusActions}>
          <button type="button" className={s.primary} onClick={onPay}>
            Lanjutkan pembayaran
          </button>
          {checkButton(false)}
        </div>
      </div>
    );

  if (phase === "expired" || phase === "closed")
    return (
      <div className={s.missing} role="alert">
        <strong>
          {phase === "expired"
            ? "Waktu pembayaran QRIS habis"
            : "Pembayaran QRIS ditutup"}
        </strong>
        Pesanan ini tidak dikirim ke barista. Kamu bisa memesan lagi dari menu.
        <div className={s.statusActions}>{checkButton(false)}</div>
      </div>
    );

  if (phase === "unknown")
    return (
      <div className={s.cashier} role="status">
        <strong>Status pembayaran belum pasti</strong>
        Kami sedang memastikan pembayaranmu ke penyedia QRIS. Jangan bayar
        ulang.
        <div className={s.statusActions}>
          {checkButton(true)}
          <button type="button" className={s.secondary} onClick={onPay}>
            Lanjutkan pembayaran
          </button>
        </div>
      </div>
    );

  if (phase === "paid")
    return (
      <div className={s.cashier} role="status">
        <strong>Pembayaran QRIS diterima</strong>
        Pesananmu sedang diproses.
        <div className={s.statusActions}>{checkButton(false)}</div>
      </div>
    );

  if (checkoutUrl)
    return (
      <div className={s.cashier} role="status">
        <strong>Pesanan ini belum dibayar</strong>
        Selesaikan pembayaran {amount} di halaman pembayaran QRIS DOKU. Status
        diperbarui otomatis setelah pembayaran masuk.
        <div className={s.statusActions}>
          <a className={s.primary} href={checkoutUrl}>
            Buka pembayaran QRIS
          </a>
          {checkButton(false)}
        </div>
      </div>
    );

  return (
    <div className={s.cashier} role="status">
      <strong>Menyiapkan halaman pembayaran QRIS...</strong>
      Halaman pembayaran QRIS DOKU sedang disiapkan. Kamu bisa memeriksa status
      pembayaran atau melanjutkan ke halaman pembayaran.
      <div className={s.statusActions}>
        <button type="button" className={s.primary} onClick={onPay}>
          Lanjutkan pembayaran
        </button>
        {checkButton(false)}
      </div>
    </div>
  );
}

function StatusNotice({
  order,
  busy,
  checking,
  onPay,
  onClaim,
  onCheck,
}: {
  order: TableOrder;
  busy: boolean;
  checking: boolean;
  onPay: () => void;
  onClaim: (order: TableOrder) => void;
  onCheck: () => void;
}) {
  const amount = rupiah(order.total);
  switch (order.status) {
    case "awaiting_cashier":
      return (
        <p className={s.cashier}>
          <strong>Tunjukkan nomor {order.displayNo} ke kasir</strong>
          Bayar {amount}. Pesanan mulai dibuat setelah lunas.
        </p>
      );
    case "awaiting_payment":
      if (isDokuPayment(order))
        return (
          <DokuStatusNotice
            order={order}
            checking={checking}
            onPay={onPay}
            onCheck={onCheck}
          />
        );
      if (paymentMissing(order))
        return (
          <div className={s.missing} role="alert">
            <strong>Kasir belum menemukan {amount}</strong>
            Cek riwayat di e-wallet-mu. Kalau belum terbayar, buka QRIS dan
            bayar lagi. Kalau nominalnya kurang atau mau bayar tunai, tunjukkan
            nomor {order.displayNo} ke kasir.
            <div className={s.statusActions}>
              <button type="button" className={s.primary} onClick={onPay}>
                Buka QRIS
              </button>
              <button
                type="button"
                className={s.secondary}
                disabled={busy}
                onClick={() => onClaim(order)}
              >
                Sudah bayar, cek lagi
              </button>
            </div>
          </div>
        );
      return (
        <p className={s.cashier}>
          <strong>Pesanan ini belum dibayar</strong>
          Scan QRIS kafe dan ketik {amount}, lalu tekan Saya sudah bayar.
        </p>
      );
    case "payment_review":
      return (
        <p className={`${s.cashier} ${s.checking}`}>
          <strong>
            <i aria-hidden="true" />
            Kasir sedang mengecek pembayaranmu
          </strong>
          {isDokuPayment(order)
            ? `Pembayaran QRIS DOKU yang masuk sedang dipastikan kasir. Jangan bayar ulang. Kalau lama, tunjukkan nomor ${order.displayNo} ke kasir.`
            : `Biasanya kurang dari semenit. Jangan bayar ulang. Kalau lama, tunjukkan nomor ${order.displayNo} ke kasir.`}
        </p>
      );
    case "cancelled":
      return (
        <p className={s.cashier}>
          {order.cancelReason && <strong>Alasan: {order.cancelReason}</strong>}
          {order.timeline.paidAt
            ? "Hubungi kasir untuk pengembalian uangmu."
            : wasClaimed(order)
              ? `Kalau kamu sudah membayar, tunjukkan nomor ${order.displayNo} ke kasir.`
              : "Kamu belum dikenai biaya apa pun."}
        </p>
      );
    case "expired":
      return (
        <p className={s.cashier}>
          Pesanan ini tidak dikirim ke barista. Kamu bisa memesan lagi dari
          menu.
        </p>
      );
    default:
      return null;
  }
}

export function StatusView({
  order,
  others,
  busy,
  onSelect,
  onMenu,
  onPay,
  onClaim,
  onRefresh,
  onCancel,
}: {
  order: TableOrder | undefined;
  others: TableOrder[];
  busy: boolean;
  onSelect: (id: string) => void;
  onMenu: () => void;
  onPay: () => void;
  onClaim: (order: TableOrder) => void;
  onRefresh: (order: TableOrder) => Promise<void>;
  onCancel: (order: TableOrder) => Promise<boolean>;
}) {
  const [confirming, setConfirming] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  if (!order) {
    return (
      <>
        <AppBar
          title="Status pesanan"
          kicker="Pesanan"
          onBack={onMenu}
          backLabel="Ke menu"
        />
        <div className={s.empty}>
          <h2>Belum ada pesanan</h2>
          <p>Pesanan yang kamu kirim dari meja ini muncul di sini.</p>
          <button type="button" className={s.primary} onClick={onMenu}>
            Lihat menu
          </button>
        </div>
      </>
    );
  }

  async function check() {
    if (!order) return;
    setChecking(true);
    try {
      await onRefresh(order);
    } finally {
      setChecking(false);
    }
  }

  const steps = timeline(order);
  return (
    <>
      <AppBar
        title="Status pesanan"
        kicker={order.table.label}
        onBack={onMenu}
        backLabel="Ke menu"
      />
      <div className={s.status}>
        <header className={s.statusHead}>
          <p className={s.eyebrow}>Nomor pesanan</p>
          <p className={s.statusNumber}>{order.displayNo}</p>
          <p className={s.statusLine} aria-live="polite">
            {statusHeadline(order)}
          </p>
          <p>
            a.n. {order.customerName} · {order.table.label} ·{" "}
            {time(order.createdAt)}
          </p>
          <PaymentChip order={order} />
        </header>

        <StatusNotice
          order={order}
          busy={busy}
          checking={checking}
          onPay={onPay}
          onClaim={onClaim}
          onCheck={check}
        />
        {!isDokuPayment(order) &&
          needsPayment(order) &&
          !paymentMissing(order) && (
            <button type="button" className={s.primary} onClick={onPay}>
              Buka QRIS
            </button>
          )}

        {steps.length > 0 && (
          <ol className={s.timeline}>
            {steps.map((step) => (
              <li
                key={step.id}
                data-state={step.state}
                aria-current={step.state === "now" ? "step" : undefined}
              >
                <span className={s.dot} aria-hidden="true">
                  {step.state === "done" && (
                    <CheckIcon size={15} weight="bold" />
                  )}
                </span>
                <div>
                  <strong>
                    {step.title}
                    <span className={s.srOnly}>
                      {step.state === "done"
                        ? ", selesai"
                        : step.state === "now"
                          ? ", sedang berlangsung"
                          : ", belum"}
                    </span>
                  </strong>
                  {step.state !== "todo" && <span>{step.detail}</span>}
                </div>
                <time dateTime={step.at}>
                  {step.state === "done" ? time(step.at) : ""}
                </time>
              </li>
            ))}
          </ol>
        )}

        <details className={s.details}>
          <summary>
            Rincian pesanan · {itemCount(order)} item
            <CaretRightIcon size={18} aria-hidden="true" />
          </summary>
          <OrderLines order={order} />
        </details>

        {canCancel(order) &&
          (confirming === order.id ? (
            <div className={s.confirm}>
              <p>Batalkan pesanan {order.displayNo}?</p>
              <div>
                <button
                  type="button"
                  className={s.secondary}
                  onClick={() => setConfirming(null)}
                >
                  Tidak jadi
                </button>
                <button
                  type="button"
                  className={s.danger}
                  disabled={busy}
                  onClick={async () => {
                    await onCancel(order);
                    setConfirming(null);
                  }}
                >
                  Ya, batalkan
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              className={s.textButton}
              onClick={() => setConfirming(order.id)}
            >
              Batalkan pesanan
            </button>
          ))}

        {others.length > 0 && (
          <section className={s.others} aria-labelledby="pesanan-lain">
            <h2 id="pesanan-lain">Pesanan lain dari HP ini</h2>
            {others.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => {
                  onSelect(entry.id);
                  window.scrollTo({ top: 0, behavior: "instant" });
                }}
              >
                <span>
                  {entry.displayNo} · {rupiah(entry.total)}
                </span>
                <span>{orderLabel(entry)}</span>
              </button>
            ))}
          </section>
        )}
      </div>
      <div className={s.bottomBar}>
        <button type="button" className={s.secondary} onClick={onMenu}>
          <PlusIcon size={18} aria-hidden="true" />
          Pesan lagi
        </button>
      </div>
    </>
  );
}
