"use client";

import { useState } from "react";
import { ArrowUUpLeftIcon } from "@phosphor-icons/react";
import type { AdminTableOrder, TableOrderLine } from "@/lib/api-types";
import { lineName } from "@/lib/order-status";
import { fmtIDR } from "../format";
import s from "./pesanan.module.css";

export type TicketAction =
  | { kind: "pay" }
  | { kind: "missing" }
  | { kind: "status"; to: "queued" | "preparing" | "delivering" | "completed" }
  | { kind: "cancel"; reason: string }
  | { kind: "refund"; reference: string };

type Step = Extract<TicketAction, { kind: "status" }>["to"];

const NEXT: Partial<Record<AdminTableOrder["status"], [Step, string]>> = {
  queued: ["preparing", "Mulai buat"],
  preparing: ["delivering", "Siap, antar ke meja"],
  delivering: ["completed", "Sudah di meja"],
};

const BACK: Partial<Record<AdminTableOrder["status"], [Step, string]>> = {
  preparing: ["queued", "Kembalikan ke Masuk"],
  delivering: ["preparing", "Kembalikan ke Dibuat"],
};

/** Pesanan dianggap lama bila belum selesai setelah 15 menit. */
const LATE_MINUTES = 15;

export function waitingMinutes(order: AdminTableOrder, now: number): number {
  const since = order.timeline.queuedAt ?? order.createdAt;
  return Math.max(0, Math.floor((now - Date.parse(since)) / 60_000));
}

function PaymentChip({ order }: { order: AdminTableOrder }) {
  if (order.status === "payment_review")
    return (
      <span className={s.chipReview}>Perlu dicek · {fmtIDR(order.total)}</span>
    );
  if (order.timeline.paidAt)
    return (
      <span className={s.chipPaid}>
        Lunas · {order.paymentMethod === "qris" ? "QRIS" : "Kasir"}
      </span>
    );
  return (
    <span className={s.chipWait}>Belum bayar · {fmtIDR(order.total)}</span>
  );
}

function TicketLine({ line }: { line: TableOrderLine }) {
  const { name, serving } = lineName(line);
  return (
    <li>
      <b>{line.quantity}×</b>
      <span>
        {name}{" "}
        {serving && (
          <strong className={s.serving} data-serving={line.serving}>
            {serving}
          </strong>
        )}
        {line.addOns.length > 0 && (
          <small>+ {line.addOns.map((addOn) => addOn.name).join(", ")}</small>
        )}
        {line.note && <em>“{line.note}”</em>}
      </span>
    </li>
  );
}

/** Isian singkat di dalam tiket: alasan batal atau referensi pengembalian. */
export function TicketForm({
  label,
  placeholder,
  submit,
  busy,
  onSubmit,
  onClose,
}: {
  label: string;
  placeholder: string;
  submit: string;
  busy: boolean;
  onSubmit: (value: string) => void;
  onClose?: () => void;
}) {
  const [value, setValue] = useState("");
  return (
    <form
      className={s.form}
      onSubmit={(event) => {
        event.preventDefault();
        if (value.trim()) onSubmit(value.trim());
      }}
    >
      <label>
        {label}
        <input
          value={value}
          required
          maxLength={120}
          placeholder={placeholder}
          onChange={(event) => setValue(event.target.value)}
        />
      </label>
      <div>
        {onClose && (
          <button type="button" className={s.quiet} onClick={onClose}>
            Tidak jadi
          </button>
        )}
        <button type="submit" className={s.warn} disabled={busy}>
          {submit}
        </button>
      </div>
    </form>
  );
}

export function Ticket({
  order,
  now,
  fresh,
  busy,
  onAction,
}: {
  order: AdminTableOrder;
  now: number;
  fresh: boolean;
  busy: boolean;
  onAction: (order: AdminTableOrder, action: TicketAction) => void;
}) {
  const [cancelling, setCancelling] = useState(false);
  const minutes = waitingMinutes(order, now);
  const refunding = order.status === "cancelled";
  const next = NEXT[order.status];
  const back = BACK[order.status];
  const payable =
    order.status === "awaiting_cashier" || order.status === "payment_review";

  return (
    <article
      className={s.ticket}
      data-fresh={fresh || undefined}
      aria-label={`Pesanan ${order.displayNo}, ${order.table.label}`}
    >
      <header>
        <strong>{order.table.label}</strong>
        <span>#{order.displayNo}</span>
      </header>
      <p className={s.meta}>
        {order.customerName}
        {order.table.area && ` · ${order.table.area}`} ·{" "}
        <span data-late={(!refunding && minutes >= LATE_MINUTES) || undefined}>
          {minutes < 1 ? "baru saja" : `${minutes} mnt`}
        </span>
      </p>
      <PaymentChip order={order} />

      <ul className={s.lines}>
        {order.lines.map((line, index) => (
          <TicketLine key={index} line={line} />
        ))}
      </ul>

      {refunding ? (
        <>
          <p className={s.reason}>
            Batal: {order.cancelReason}. Kembalikan {fmtIDR(order.total)}.
          </p>
          <TicketForm
            label="Referensi pengembalian"
            placeholder="Mis. tunai laci 1"
            submit="Uang sudah dikembalikan"
            busy={busy}
            onSubmit={(reference) =>
              onAction(order, { kind: "refund", reference })
            }
          />
        </>
      ) : cancelling ? (
        <TicketForm
          label="Alasan pembatalan"
          placeholder="Mis. bahan habis"
          submit="Batalkan pesanan"
          busy={busy}
          onClose={() => setCancelling(false)}
          onSubmit={(reason) => onAction(order, { kind: "cancel", reason })}
        />
      ) : (
        <>
          {payable && (
            <button
              type="button"
              className={s.pay}
              disabled={busy}
              onClick={() => onAction(order, { kind: "pay" })}
            >
              {order.status === "payment_review"
                ? "Pembayaran sudah cocok"
                : "Terima pembayaran"}
            </button>
          )}
          {next && (
            <button
              type="button"
              className={s.next}
              disabled={busy}
              onClick={() => onAction(order, { kind: "status", to: next[0] })}
            >
              {next[1]}
            </button>
          )}
          <div className={s.small}>
            {back && (
              <button
                type="button"
                className={s.quiet}
                disabled={busy}
                title={back[1]}
                onClick={() => onAction(order, { kind: "status", to: back[0] })}
              >
                <ArrowUUpLeftIcon size={16} aria-hidden="true" />
                {back[1]}
              </button>
            )}
            <button
              type="button"
              className={s.quiet}
              disabled={busy}
              onClick={() => setCancelling(true)}
            >
              Batalkan
            </button>
          </div>
        </>
      )}
    </article>
  );
}
