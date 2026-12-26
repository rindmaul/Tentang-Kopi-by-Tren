"use client";

import { useState, type ReactNode } from "react";
import type { AdminTableOrder } from "@/lib/api-types";
import {
  dokuPhase,
  isDokuPayment,
  lineName,
  type DokuPaymentPhase,
} from "@/lib/order-status";
import { fmtIDR } from "../format";
import { TicketForm, type TicketAction } from "./Ticket";
import s from "./pesanan.module.css";

/** Klaim yang belum dicek selama ini ditandai supaya kasir segera melihatnya. */
const SLOW_MINUTES = 2;

const minutesSince = (iso: string | undefined, now: number) =>
  iso ? Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000)) : 0;

const ago = (minutes: number) => (minutes < 1 ? "baru saja" : `${minutes} mnt`);

const summary = (order: AdminTableOrder) =>
  order.lines
    .map((line) => {
      const { name, serving } = lineName(line);
      return `${line.quantity}× ${name}${serving ? ` (${serving})` : ""}`;
    })
    .join(", ");

/** Keadaan pembayaran QRIS DOKU yang belum lunas di jalur Cek QRIS. */
function dokuWaitingLabel(phase: DokuPaymentPhase | null): string {
  switch (phase) {
    case "preparing":
      return "Menyiapkan halaman pembayaran";
    case "pending":
      return "Menunggu pembayaran QRIS DOKU";
    case "unknown":
      return "Status pembayaran belum pasti";
    case "failed":
      return "Pembayaran QRIS gagal";
    case "expired":
      return "Waktu pembayaran QRIS habis";
    case "closed":
      return "Pembayaran QRIS ditutup";
    case "paid":
      return "Pembayaran diterima";
    default:
      return "Menunggu pembayaran QRIS DOKU";
  }
}

/**
 * Satu QRIS yang perlu ditangani kasir. Untuk QRIS statis legacy, nominal
 * dicocokkan dengan notifikasi di aplikasi merchant. Untuk QRIS DOKU, kartu ini
 * menjadi fallback manual saat pembayaran belum tercatat otomatis (pending)
 * atau perlu ditinjau (payment_review); QRIS DOKU yang sudah masuk tidak boleh
 * ditandai "Belum masuk".
 */
export function QrisCheck({
  order,
  same,
  now,
  fresh,
  busy,
  onAction,
}: {
  order: AdminTableOrder;
  /** Pesanan lain di jalur ini dengan total yang sama. */
  same: AdminTableOrder[];
  now: number;
  fresh: boolean;
  busy: boolean;
  onAction: (order: AdminTableOrder, action: TicketAction) => void;
}) {
  const [cancelling, setCancelling] = useState(false);
  const doku = isDokuPayment(order);
  const review = order.status === "payment_review";
  const phase = dokuPhase(order);
  const missing = !doku && order.payment?.state === "missing";
  const state = review ? "claimed" : missing ? "missing" : "unpaid";
  const waited = minutesSince(
    review
      ? (order.payment?.claimedAt ?? order.payment?.paidAt ?? order.createdAt)
      : order.payment?.missingAt,
    now,
  );
  const waitingAge = ago(minutesSince(order.createdAt, now));

  let chip: ReactNode;
  if (review) {
    chip = (
      <span
        className={s.chipWait}
        data-late={waited >= SLOW_MINUTES || undefined}
      >
        {doku ? "Perlu dicek" : "Minta dicek"} · {ago(waited)}
      </span>
    );
  } else if (missing) {
    chip = (
      <span className={s.chipReview}>Ditandai belum masuk · {ago(waited)}</span>
    );
  } else if (doku) {
    const label = dokuWaitingLabel(phase);
    if (phase === "failed" || phase === "expired" || phase === "closed")
      chip = <span className={s.chipReview}>{label}</span>;
    else if (phase === "unknown")
      chip = <span className={s.chipWait}>{label}</span>;
    else if (phase === "preparing" || phase === "pending")
      chip = (
        <span className={s.chipIdle}>
          {label} · {waitingAge}
        </span>
      );
    else chip = <span className={s.chipIdle}>{label}</span>;
  } else {
    chip = <span className={s.chipIdle}>Menunggu pelanggan bayar</span>;
  }

  // QRIS statis yang sudah diklaim tidak dibatalkan dari kartu ini; QRIS DOKU
  // di payment_review perlu bisa ditolak kasir (mis. pembayaran terlambat).
  const cancelVisible = !review || doku;

  return (
    <article
      className={s.qcard}
      data-state={state}
      data-fresh={fresh || undefined}
      aria-label={`Cek QRIS pesanan ${order.displayNo}, ${order.table.label}`}
    >
      <header>
        <strong>{order.table.label}</strong>
        <span>#{order.displayNo}</span>
      </header>
      <p className={s.meta}>
        {order.customerName} · pesan {ago(minutesSince(order.createdAt, now))}
      </p>
      <p className={s.amount}>{fmtIDR(order.total)}</p>
      {chip}
      {same.length > 0 && (
        <p className={s.same}>
          Nominal sama dengan{" "}
          {same.map((other) => `#${other.displayNo}`).join(", ")}. Cocokkan juga
          nama dan jamnya.
        </p>
      )}
      <p className={s.items}>{summary(order)}</p>

      {cancelling ? (
        <TicketForm
          label="Alasan pembatalan"
          placeholder="Mis. pelanggan sudah pergi"
          submit="Batalkan pesanan"
          busy={busy}
          onClose={() => setCancelling(false)}
          onSubmit={(reason) => onAction(order, { kind: "cancel", reason })}
        />
      ) : (
        <>
          <div className={s.qactions}>
            <button
              type="button"
              className={review ? s.pay : s.ghost}
              disabled={busy}
              onClick={() => onAction(order, { kind: "pay" })}
            >
              {review || doku ? "Uang masuk" : "Uang sudah masuk"}
            </button>
            {review && !doku && (
              <button
                type="button"
                className={s.ghost}
                disabled={busy}
                onClick={() => onAction(order, { kind: "missing" })}
              >
                Belum masuk
              </button>
            )}
          </div>
          {cancelVisible && (
            <div className={s.small}>
              <button
                type="button"
                className={s.quiet}
                disabled={busy}
                onClick={() => setCancelling(true)}
              >
                Batalkan
              </button>
            </div>
          )}
        </>
      )}
    </article>
  );
}
