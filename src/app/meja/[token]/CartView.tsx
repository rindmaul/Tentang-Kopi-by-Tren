"use client";

import { useEffect, useRef } from "react";
import { CoffeeIcon, PlusIcon } from "@phosphor-icons/react";
import { rupiah } from "@/content/format";
import type {
  TableInfo,
  TableOrder,
  TablePaymentMethod,
} from "@/lib/api-types";
import {
  cartCount,
  cartTotal,
  unitPrice,
  type Cart,
  type PricedItem,
} from "@/lib/order-cart";
import {
  SERVING_LABEL,
  type OrderSection,
  type Serving,
} from "@/lib/order-menu";
import { AppBar, Stepper } from "./parts";
import s from "./meja.module.css";

type Named = { name: string; serving: Serving | null };

export function CartView({
  table,
  catalog,
  cart,
  pending,
  busy,
  canOrder,
  error,
  fieldErrors,
  onBack,
  onQuantity,
  onName,
  onMethod,
  onResume,
  onSubmit,
}: {
  table: TableInfo;
  catalog: { sections: OrderSection[]; items: Map<string, PricedItem> };
  cart: Cart;
  /** Pesanan QRIS dari HP ini yang masih menunggu pembayaran. */
  pending?: TableOrder;
  busy: boolean;
  canOrder: boolean;
  error: string | null;
  fieldErrors: Record<string, string>;
  onBack: () => void;
  onQuantity: (id: string, quantity: number) => void;
  onName: (name: string) => void;
  onMethod: (method: TablePaymentMethod) => void;
  onResume: () => void;
  onSubmit: () => void;
}) {
  const nameInput = useRef<HTMLInputElement>(null);
  const nameError = fieldErrors.customerName;
  const total = cartTotal(cart.lines, catalog.items);
  const count = cartCount(cart.lines);

  // Nama tampil sama dengan di menu: tanpa awalan Ice/Hot, dengan label sajian.
  const names = new Map<string, Named>(
    catalog.sections.flatMap((section) =>
      section.cards.flatMap((card) =>
        card.options.map((option): [string, Named] => [
          option.item.id,
          { name: card.name, serving: option.serving },
        ]),
      ),
    ),
  );

  useEffect(() => {
    if (nameError) nameInput.current?.focus();
  }, [nameError]);

  const methods: {
    id: TablePaymentMethod;
    enabled: boolean;
    title: string;
    detail: string;
  }[] = [
    {
      id: "qris",
      enabled: table.payment.qris,
      title: "QRIS dari HP",
      detail:
        "Bayar lewat halaman pembayaran QRIS DOKU Checkout. Pesanan masuk ke barista setelah pembayaran terkonfirmasi otomatis.",
    },
    {
      id: "cashier",
      enabled: table.payment.cashier,
      title: "Bayar di kasir",
      detail:
        "Tunai atau QRIS di kasir. Pesanan dibuat setelah kasir menerima pembayaran.",
    },
  ];
  const available = methods.filter((method) => method.enabled);
  const method = available.some((entry) => entry.id === cart.method)
    ? cart.method
    : available[0]?.id;

  useEffect(() => {
    // QRIS bisa nonaktif setelah pilihan lama tersimpan di perangkat ini.
    if (method && method !== cart.method) onMethod(method);
  }, [method, cart.method, onMethod]);

  return (
    <>
      <AppBar
        title="Pesanan kamu"
        kicker={table.table.label}
        onBack={onBack}
        backLabel="Kembali ke menu"
      />
      {cart.lines.length === 0 ? (
        <div className={s.empty}>
          <h2>Pesananmu masih kosong</h2>
          <p>Pilih dulu dari menu, nanti muncul di sini.</p>
          <button type="button" className={s.primary} onClick={onBack}>
            Lihat menu
          </button>
        </div>
      ) : (
        <form
          className={s.cart}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (!busy && canOrder) onSubmit();
          }}
        >
          {pending && (
            <p className={s.pending}>
              Pesanan {pending.displayNo} · {rupiah(pending.total)} belum
              selesai dibayar. Selesaikan atau batalkan dulu sebelum mengirim
              pesanan lain.
              <button type="button" className={s.textButton} onClick={onResume}>
                Lanjut bayar
              </button>
            </p>
          )}
          <p className={s.deliver}>
            <CoffeeIcon size={24} aria-hidden="true" />
            <span>
              <strong>Diantar ke {table.table.label}</strong>
              Tetap di meja, kami yang datang.
            </span>
          </p>

          <ul className={s.cartLines}>
            {cart.lines.map((line, index) => {
              const named = names.get(line.itemId);
              const name =
                named?.name ?? catalog.items.get(line.itemId)?.name ?? "Menu";
              const unit = unitPrice(line, catalog.items) ?? 0;
              const problem =
                fieldErrors[`lines[${index}].itemId`] ??
                fieldErrors[`lines[${index}].addOns`] ??
                fieldErrors[`lines[${index}].quantity`] ??
                fieldErrors[`lines[${index}].note`];
              return (
                <li key={line.id}>
                  <div>
                    <p className={s.lineName}>
                      {name}
                      {named?.serving && (
                        <span className={s.tag}>
                          {SERVING_LABEL[named.serving]}
                        </span>
                      )}
                    </p>
                    {line.addOns.length > 0 && (
                      <p>
                        +{" "}
                        {line.addOns
                          .map((id) => catalog.items.get(id)?.name)
                          .filter(Boolean)
                          .join(", ")}
                      </p>
                    )}
                    {line.note && <p className={s.lineNote}>“{line.note}”</p>}
                    <p>
                      {line.quantity} × {rupiah(unit)}
                    </p>
                    {problem && (
                      <p className={s.problem} role="alert">
                        {problem}
                      </p>
                    )}
                  </div>
                  <div className={s.lineSide}>
                    <strong>{rupiah(unit * line.quantity)}</strong>
                    <Stepper
                      small
                      removable
                      value={line.quantity}
                      max={table.limits.maxQuantity}
                      label={name}
                      onChange={(quantity) => onQuantity(line.id, quantity)}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
          <button type="button" className={s.textButton} onClick={onBack}>
            <PlusIcon size={18} aria-hidden="true" />
            Tambah menu lain
          </button>

          <label className={s.field}>
            <span>Nama pemesan</span>
            <input
              ref={nameInput}
              type="text"
              value={cart.name}
              autoComplete="given-name"
              placeholder="Mis. Rina"
              maxLength={table.limits.maxNameLength}
              aria-invalid={Boolean(nameError)}
              aria-describedby="nama-keterangan"
              onChange={(event) => onName(event.target.value)}
            />
            <small id="nama-keterangan" data-error={Boolean(nameError)}>
              {nameError ?? "Kami panggil nama ini saat mengantar."}
            </small>
          </label>

          <fieldset className={s.methods}>
            <legend>Cara bayar</legend>
            {available.map((entry) => (
              <label key={entry.id}>
                <input
                  type="radio"
                  name="cara-bayar"
                  checked={method === entry.id}
                  onChange={() => onMethod(entry.id)}
                />
                <span>
                  <strong>{entry.title}</strong>
                  {entry.detail}
                </span>
              </label>
            ))}
          </fieldset>

          <dl className={s.summary}>
            <div>
              <dt>Subtotal · {count} item</dt>
              <dd>{rupiah(total)}</dd>
            </div>
            <div>
              <dt>Total</dt>
              <dd>{rupiah(total)}</dd>
            </div>
          </dl>

          <div className={s.checkout}>
            {error && (
              <p className={s.problem} role="alert">
                {error}
              </p>
            )}
            {!canOrder && (
              <p className={s.alert} role="status">
                {table.orderingEnabled
                  ? "Kedai sedang tutup. Pesanan bisa dikirim saat kedai buka."
                  : "Pemesanan dari meja sedang dinonaktifkan. Silakan pesan di kasir."}
              </p>
            )}
            <button
              type="submit"
              className={s.primary}
              disabled={busy || !canOrder}
            >
              {busy
                ? "Mengirim pesanan…"
                : method === "qris"
                  ? `Bayar ${rupiah(total)}`
                  : `Kirim pesanan · ${rupiah(total)}`}
            </button>
          </div>
        </form>
      )}
    </>
  );
}
