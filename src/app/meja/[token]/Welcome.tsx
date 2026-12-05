"use client";

import Image from "next/image";
import type { TableInfo, TableOrder } from "@/lib/api-types";
import { ActiveOrder } from "./parts";
import s from "./meja.module.css";

const clock = (value: string) => value.replace(":", ".");

export function Welcome({
  table,
  active,
  onStart,
  onOpenActive,
}: {
  table: TableInfo;
  active?: TableOrder;
  onStart: () => void;
  onOpenActive: () => void;
}) {
  const { number, label, area } = table.table;
  const hours = table.hours
    ? `${clock(table.hours.open)}–${clock(table.hours.close)}`
    : null;
  const payments = [
    table.payment.qris && "QRIS",
    table.payment.cashier && "di kasir",
  ].filter(Boolean);

  return (
    <section className={s.welcome}>
      <div className={s.daylight} aria-hidden="true" />
      <div className={s.welcomeBody}>
        <p className={s.brand}>
          <Image
            src="/images/hero/logo-badge.webp"
            alt=""
            width={36}
            height={36}
          />
          Tentang Kopi by TREN
        </p>
        <div
          className={s.giant}
          data-number={String(number).padStart(2, "0")}
          aria-hidden="true"
        />
        <p className={s.eyebrow}>
          Kamu duduk di {label}
          {area && ` · ${area}`}
        </p>
        <h1 className={s.welcomeTitle} tabIndex={-1}>
          Pesan dari meja, kami antar ke sini.
        </h1>
        <p className={s.hours} data-open={table.isOpen}>
          {table.isOpen
            ? `Buka hari ini ${hours}`
            : hours
              ? `Sedang tutup · buka ${hours}`
              : "Hari ini tutup"}
        </p>
        {!table.orderingEnabled && (
          <p className={s.alert} role="status">
            Pemesanan dari meja sedang dinonaktifkan. Kamu tetap bisa melihat
            menu dan memesan di kasir.
          </p>
        )}
        <ol className={s.steps}>
          <li>Pilih menu dan atur sesuai selera</li>
          <li>Bayar {payments.join(" atau ")}</li>
          <li>Pesanan diantar ke mejamu</li>
        </ol>
        <div className={s.welcomeActions}>
          {active && <ActiveOrder order={active} onOpen={onOpenActive} />}
          <button type="button" className={s.primary} onClick={onStart}>
            Lihat menu
          </button>
          <p>Bukan {label}? Scan QR di mejamu, atau panggil staf kami.</p>
        </div>
      </div>
    </section>
  );
}
