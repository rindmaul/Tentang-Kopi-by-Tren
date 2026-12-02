"use client";

import {
  ArrowLeftIcon,
  CaretRightIcon,
  MinusIcon,
  PlusIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import { rupiah } from "@/content/format";
import type { TableOrder, TableOrderLine } from "@/lib/api-types";
import { lineName, statusLabel } from "@/lib/order-status";
import s from "./meja.module.css";

export function AppBar({
  title,
  kicker,
  onBack,
  backLabel,
  children,
}: {
  title: string;
  kicker: string;
  onBack: () => void;
  backLabel: string;
  children?: React.ReactNode;
}) {
  return (
    <header className={s.appbar}>
      <button
        type="button"
        className={s.iconButton}
        onClick={onBack}
        aria-label={backLabel}
      >
        <ArrowLeftIcon size={22} aria-hidden="true" />
      </button>
      <div className={s.appbarTitle}>
        <span>{kicker}</span>
        <h1 tabIndex={-1}>{title}</h1>
      </div>
      {children}
    </header>
  );
}

export function Stepper({
  value,
  max,
  label,
  small,
  removable,
  onChange,
}: {
  value: number;
  max: number;
  label: string;
  small?: boolean;
  /** Tombol kurang pada jumlah 1 menghapus baris. */
  removable?: boolean;
  onChange: (value: number) => void;
}) {
  const removing = removable && value <= 1;
  return (
    <div
      className={small ? `${s.stepper} ${s.stepperSmall}` : s.stepper}
      role="group"
      aria-label={`Jumlah ${label}`}
    >
      <button
        type="button"
        onClick={() => onChange(value - 1)}
        disabled={!removable && value <= 1}
        aria-label={removing ? `Hapus ${label}` : `Kurangi ${label}`}
      >
        {removing ? (
          <TrashIcon size={18} aria-hidden="true" />
        ) : (
          <MinusIcon size={18} aria-hidden="true" />
        )}
      </button>
      <output aria-live="polite">{value}</output>
      <button
        type="button"
        onClick={() => onChange(value + 1)}
        disabled={value >= max}
        aria-label={`Tambah ${label}`}
      >
        <PlusIcon size={18} aria-hidden="true" />
      </button>
    </div>
  );
}

/** Pengingat pesanan yang sedang berjalan. */
export function ActiveOrder({
  order,
  onOpen,
}: {
  order: TableOrder;
  onOpen: () => void;
}) {
  return (
    <button type="button" className={s.activeOrder} onClick={onOpen}>
      <span>
        <strong>Pesanan {order.displayNo}</strong> ·{" "}
        {statusLabel(order.status).toLowerCase()}
      </span>
      <CaretRightIcon size={18} aria-hidden="true" />
    </button>
  );
}

export function LineDetails({ line }: { line: TableOrderLine }) {
  return (
    <>
      {line.addOns.length > 0 && (
        <small>+ {line.addOns.map((addOn) => addOn.name).join(", ")}</small>
      )}
      {line.note && <small>“{line.note}”</small>}
    </>
  );
}

export function OrderLines({ order }: { order: TableOrder }) {
  return (
    <>
      <ul className={s.orderLines}>
        {order.lines.map((line, index) => {
          const { name, serving } = lineName(line);
          return (
            <li key={index}>
              <span>
                {line.quantity}× {name}{" "}
                {serving && <span className={s.tag}>{serving}</span>}
                <LineDetails line={line} />
              </span>
              <span className={s.amount}>{rupiah(line.lineTotal)}</span>
            </li>
          );
        })}
      </ul>
      <p className={s.orderTotal}>
        <span>Total</span>
        <span>{rupiah(order.total)}</span>
      </p>
    </>
  );
}
