"use client";

import { useState } from "react";
import { CaretRightIcon, CheckIcon, PlusIcon } from "@phosphor-icons/react";
import { CoffeeChatIcon } from "@/components/CoffeeChatIcon";
import { WHATSAPP_CONTACT_URL } from "@/content/contact";
import { rupiah } from "@/content/format";
import type { TableOrder } from "@/lib/api-types";
import {
  canCancel,
  needsPayment,
  orderLabel,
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

const date = (iso?: string) =>
  iso
    ? new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(new Date(iso))
    : "";

const itemCount = (order: TableOrder) =>
  order.lines.reduce((sum, line) => sum + line.quantity, 0);

function PaymentChip({ order }: { order: TableOrder }) {
  const via = order.paymentMethod === "qris" ? "QRIS" : "Kasir";
  if (order.timeline.paidAt)
    return (
      <span className={s.chip} data-tone="ok">
        Lunas · {via}
      </span>
    );
  if (order.status === "payment_review")
    return <span className={s.chip}>Dicek kasir · {via}</span>;
  if (paymentMissing(order))
    return (
      <span className={s.chip} data-tone="error">
        Belum ditemukan · {via}
      </span>
    );
  if (["awaiting_cashier", "awaiting_payment"].includes(order.status))
    return <span className={s.chip}>Belum bayar · {via}</span>;
  return null;
}

function StatusNotice({
  order,
  busy,
  onPay,
  onClaim,
}: {
  order: TableOrder;
  busy: boolean;
  onPay: () => void;
  onClaim: (order: TableOrder) => void;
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
          Biasanya kurang dari semenit. Jangan bayar ulang. Kalau lama,
          tunjukkan nomor {order.displayNo} ke kasir.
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
  onCancel,
}: {
  order: TableOrder | undefined;
  others: TableOrder[];
  busy: boolean;
  onSelect: (id: string) => void;
  onMenu: () => void;
  onPay: () => void;
  onClaim: (order: TableOrder) => void;
  onCancel: (order: TableOrder) => Promise<boolean>;
}) {
  const [confirming, setConfirming] = useState<string | null>(null);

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

  const steps = timeline(order);
  const confirmHref =
    order.timeline.paidAt && WHATSAPP_CONTACT_URL
      ? `${WHATSAPP_CONTACT_URL}?text=${encodeURIComponent(
          [
            `Halo Kasir Tentang Kopi, saya sudah menyelesaikan pembayaran pesanan ${order.displayNo} di ${order.table.label} dan ingin konfirmasi pesanan.`,
            `Nama pemesan: ${order.customerName}`,
            `Tanggal/jadwal: ${date(order.createdAt)} · ${time(order.createdAt)} WIB`,
            `Total pembayaran: ${rupiah(order.total)}`,
          ].join("\n"),
        )}`
      : null;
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
          onPay={onPay}
          onClaim={onClaim}
        />
        {needsPayment(order) && !paymentMissing(order) && (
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

        {confirmHref && (
          <a
            className={`${s.secondary} ${s.confirmWa}`}
            href={confirmHref}
            target="_blank"
            rel="noopener noreferrer"
          >
            <CoffeeChatIcon size={24} tone="on-light" />
            Konfirmasi Pesanan via WhatsApp
          </a>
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
