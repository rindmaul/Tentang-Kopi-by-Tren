"use client";

import { useState } from "react";
import type { AdminTableOrder } from "@/lib/api-types";
import { lineName } from "@/lib/order-status";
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

/**
 * Satu QRIS yang perlu dicocokkan dengan notifikasi di aplikasi merchant.
 * Nominal paling besar karena itulah yang dicari kasir; isi pesanan cukup satu
 * baris karena tiket lengkapnya muncul di lajur Masuk setelah lunas.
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
  const claimed = order.status === "payment_review";
  const missing = order.payment?.state === "missing";
  const state = claimed ? "claimed" : missing ? "missing" : "unpaid";
  const waited = minutesSince(
    claimed ? order.payment?.claimedAt : order.payment?.missingAt,
    now,
  );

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
      {claimed ? (
        <span
          className={s.chipWait}
          data-late={waited >= SLOW_MINUTES || undefined}
        >
          Minta dicek · {ago(waited)}
        </span>
      ) : missing ? (
        <span className={s.chipReview}>
          Ditandai belum masuk · {ago(waited)}
        </span>
      ) : (
        <span className={s.chipIdle}>Menunggu pelanggan bayar</span>
      )}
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
              className={claimed ? s.pay : s.ghost}
              disabled={busy}
              onClick={() => onAction(order, { kind: "pay" })}
            >
              {claimed ? "Uang masuk" : "Uang sudah masuk"}
            </button>
            {claimed && (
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
          {!claimed && (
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
