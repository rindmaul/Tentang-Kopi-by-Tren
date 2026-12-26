"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { buildMenuSections } from "@/content/menu-layout";
import { ApiError } from "@/lib/api";
import type { TableInfo, TableOrder } from "@/lib/api-types";
import { useCart } from "@/lib/cart-store";
import {
  cancelOrder,
  claimPayment,
  createOrder,
  listOrders,
  loadMenu,
  loadSite,
  loadTable,
  newIdempotencyKey,
  orderErrorMessage,
  refreshTableOrderPayment,
} from "@/lib/order-client";
import {
  addLine,
  pruneCart,
  sameOrder,
  setQuantity,
  toOrderRequest,
  trackPayment,
  type PricedItem,
} from "@/lib/order-cart";
import {
  buildOrderMenu,
  orderItems,
  type OrderSection,
} from "@/lib/order-menu";
import {
  isActive,
  isChecking,
  isDokuPayment,
  latestActive,
  needsPayment,
  orderLabel,
} from "@/lib/order-status";
import { usePolling } from "@/lib/use-polling";
import { CartView } from "./CartView";
import { MenuView } from "./MenuView";
import { PayView } from "./PayView";
import { StatusView } from "./StatusView";
import { Welcome } from "./Welcome";
import { useView } from "./use-view";
import s from "./meja.module.css";

type Catalog = {
  sections: OrderSection[];
  items: Map<string, PricedItem>;
};

type Failure = { title: string; message: string; retry: boolean };

const failureOf = (error: unknown): Failure =>
  error instanceof ApiError && error.code === "table_not_found"
    ? {
        title: "QR meja ini tidak berlaku",
        message:
          "Kode di meja mungkin sudah diganti. Coba scan ulang QR di mejamu, atau panggil staf kami.",
        retry: false,
      }
    : {
        title: "Halaman belum bisa dimuat",
        message: orderErrorMessage(error),
        retry: true,
      };

const upsert = (orders: TableOrder[], order: TableOrder) =>
  orders.some((entry) => entry.id === order.id)
    ? orders.map((entry) => (entry.id === order.id ? order : entry))
    : [order, ...orders];

export function TableOrdering({ token }: { token: string }) {
  const { view, go } = useView();
  const { cart, update, peek } = useCart(token);
  const [table, setTable] = useState<TableInfo | null>(null);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [orders, setOrders] = useState<TableOrder[]>([]);
  const [synced, setSynced] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<string | null>(null);

  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const known = useRef<TableOrder[]>([]);
  const currentView = useRef(view);
  // Retry pengiriman yang sama memakai kunci yang sama, jadi jaringan yang
  // putus di tengah tidak menggandakan pesanan.
  const submission = useRef<{ body: string; key: string } | null>(null);
  // Bertambah setiap ada aksi; daftar yang diminta sebelum itu sudah basi.
  const epoch = useRef(0);

  useEffect(() => {
    currentView.current = view;
  }, [view]);

  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    [],
  );

  const notify = useCallback((message: string) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(message);
    toastTimer.current = setTimeout(() => setToast(null), 2600);
  }, []);

  const clearCart = useCallback(() => {
    submission.current = null;
    update((current) => ({ ...current, lines: [] }));
  }, [update]);

  // Satu pintu untuk perubahan pesanan, supaya perpindahan status hanya
  // ditangani di sini baik dari polling maupun dari aksi pelanggan.
  const applyOrders = useCallback(
    (next: TableOrder[]) => {
      const before = known.current;
      const tracked = trackPayment(peek(), next);
      const { settled, paid } = tracked;
      const at = currentView.current;
      known.current = next;
      setOrders(next);
      setSynced(true);
      update(() => tracked.cart);

      for (const order of next) {
        const previous = before.find((entry) => entry.id === order.id);
        const changed = previous && previous.status !== order.status;
        if (!changed && order.id !== settled?.id) continue;
        const doku = isDokuPayment(order);
        // Klaim "Saya sudah bayar" hanya ada di QRIS statis dan datang dari HP
        // ini sendiri. Pembayaran DOKU masuk lewat webhook/rekonsiliasi, jadi
        // perpindahan ke payment_review perlu diberitahukan.
        if (
          previous?.status === "awaiting_payment" &&
          order.status === "payment_review"
        ) {
          if (doku) notify("Pembayaran QRIS perlu dicek kasir");
          continue;
        }
        if (previous?.status === "payment_review" && order.status === "queued")
          notify(
            doku ? "Pembayaran QRIS diterima" : "Pembayaran diterima kasir",
          );
        else if (
          previous?.status === "payment_review" &&
          order.status === "awaiting_payment"
        )
          notify("Kasir belum menemukan pembayaranmu");
        else if (order.id === settled?.id && order.status === "queued")
          notify(
            doku ? "Pembayaran QRIS diterima" : "Pembayaran diterima kasir",
          );
        else if (
          doku &&
          order.status === "queued" &&
          (previous?.status === "awaiting_payment" ||
            previous?.status === "payment_review")
        )
          notify("Pembayaran QRIS diterima");
        else if (doku && order.status === "payment_review")
          notify("Pembayaran QRIS perlu dicek kasir");
        else if (at !== "status")
          notify(
            `Pesanan ${order.displayNo}: ${orderLabel(order).toLowerCase()}`,
          );
      }
      if (!settled) return;
      if (at === "bayar") setSelectedId(settled.id);
      const emptied = at === "pesanan" && tracked.cart.lines.length === 0;
      if (paid && (at === "bayar" || emptied)) {
        setSelectedId(settled.id);
        go("status", { replace: true });
      }
    },
    [go, notify, peek, update],
  );

  const refreshOrders = useCallback(async () => {
    const started = epoch.current;
    const { orders: next } = await listOrders(token);
    // Pesanan baru saja dibuat atau dibatalkan: jangan ditimpa daftar lama.
    if (started === epoch.current) applyOrders(next);
  }, [token, applyOrders]);

  const applyCatalog = useCallback(
    (info: TableInfo, next: Catalog) => {
      setTable(info);
      setCatalog(next);
      let removed = 0;
      update((current) => {
        const pruned = pruneCart(current, next.items, info.addOns);
        removed = pruned.removed;
        return pruned.cart;
      });
      if (removed > 0)
        notify(`${removed} menu di keranjang sudah tidak tersedia`);
    },
    [notify, update],
  );

  const loadCatalog = useCallback(async () => {
    const [info, menu, site] = await Promise.all([
      loadTable(token),
      loadMenu(),
      loadSite().catch(() => null),
    ]);
    const sections = buildMenuSections(
      menu.categories,
      site?.featuredIds ?? [],
    );
    return {
      info,
      catalog: {
        sections: buildOrderMenu(sections, menu.categories),
        items: orderItems(menu.categories),
      },
    };
  }, [token]);

  useEffect(() => {
    let cancelled = false;
    loadCatalog()
      .then((loaded) => {
        if (cancelled) return;
        setFailure(null);
        applyCatalog(loaded.info, loaded.catalog);
        // Pesanan lama hanya pelengkap: kegagalannya tidak menutup menu, dan
        // dicoba lagi oleh polling di bawah.
        return refreshOrders().catch(() => {});
      })
      .catch((error) => {
        if (!cancelled) setFailure(failureOf(error));
      });
    return () => {
      cancelled = true;
    };
  }, [attempt, loadCatalog, applyCatalog, refreshOrders]);

  // Selama kasir mengecek atau pembayaran DOKU menunggu, jawabannya ditunggu
  // lebih rapat.
  const checking = orders.some(isChecking);
  const awaitingDoku = orders.some(
    (order) => isDokuPayment(order) && needsPayment(order),
  );
  usePolling(
    refreshOrders,
    catalog !== null && (!synced || orders.some(isActive)),
    checking || awaitingDoku ? 2500 : 5000,
  );

  const active = useMemo(() => latestActive(orders), [orders]);
  const payOrder =
    orders.find(needsPayment) ??
    orders.find(
      (order) => order.id === selectedId && order.paymentMethod === "qris",
    );
  const statusOrder =
    orders.find((order) => order.id === selectedId) ?? active ?? orders[0];

  if (failure && !catalog) {
    return (
      <div className={s.failure} role="alert">
        <h1>{failure.title}</h1>
        <p>{failure.message}</p>
        {failure.retry && (
          <button
            type="button"
            className={s.primary}
            onClick={() => {
              setFailure(null);
              setAttempt((value) => value + 1);
            }}
          >
            Coba lagi
          </button>
        )}
      </div>
    );
  }
  if (!table || !catalog) {
    return (
      <p className={s.loading} role="status">
        Menyiapkan mejamu…
      </p>
    );
  }

  const canOrder = table.orderingEnabled && table.isOpen;
  const ordering = { table, catalog, cart };

  function openActive() {
    if (!active) return;
    setSelectedId(active.id);
    go(needsPayment(active) ? "bayar" : "status");
  }

  async function submit() {
    if (!table || !catalog) return;
    const name = cart.name.trim();
    if (!name) {
      setFieldErrors({
        customerName: "Isi nama dulu supaya kami tahu pesanan ini milikmu.",
      });
      return;
    }
    const request = toOrderRequest(cart, token, catalog.items);
    // QRIS yang masih terbuka dilanjutkan bila isinya sama. Bila berbeda,
    // pesanan lama tidak dibatalkan diam-diam: dengan QRIS statis, pelanggan
    // bisa saja sudah membayarnya walau belum menekan "Saya sudah bayar".
    const pending = known.current.find(needsPayment);
    if (pending) {
      if (sameOrder(pending, request)) {
        setOrderError(null);
        setSelectedId(pending.id);
        go("bayar", { replace: true });
        return;
      }
      setOrderError(
        `Pesanan ${pending.displayNo} belum selesai dibayar. Bayar atau batalkan dulu sebelum mengirim pesanan lain.`,
      );
      return;
    }
    const body = JSON.stringify(request);
    if (submission.current?.body !== body)
      submission.current = { body, key: newIdempotencyKey() };

    setBusy(true);
    setOrderError(null);
    setFieldErrors({});
    try {
      const order = await createOrder(request, submission.current.key);
      epoch.current += 1;
      submission.current = null;
      setSelectedId(order.id);
      applyOrders(upsert(known.current, order));
      // Keranjang QRIS disimpan sampai lunas, supaya bisa dicoba lagi bila
      // waktu bayarnya habis.
      if (order.paymentMethod === "cashier") clearCart();
      go(needsPayment(order) ? "bayar" : "status", { replace: true });
    } catch (error) {
      await handleOrderError(error);
    } finally {
      setBusy(false);
    }
  }

  async function handleOrderError(error: unknown) {
    setOrderError(orderErrorMessage(error));
    if (!(error instanceof ApiError)) return;
    // Percobaan berikutnya adalah niat baru: server sudah menolak yang ini.
    submission.current = null;
    if (error.code === "validation_failed") setFieldErrors(error.fieldErrors());
    if (error.code === "payment_disabled")
      update((current) => ({ ...current, method: "cashier" }));
    if (error.code === "pending_payment_exists") {
      await refreshOrders().catch(() => {});
      const open = known.current.find(needsPayment);
      const checked = known.current.find(isChecking);
      if (open) {
        setSelectedId(open.id);
        go("bayar");
      } else if (checked)
        setOrderError(
          `Pembayaran pesanan ${checked.displayNo} masih dicek kasir. Tunggu sebentar, atau pilih bayar di kasir.`,
        );
      else
        setOrderError(
          "Masih ada pembayaran QRIS yang belum selesai dari meja lain. Selesaikan di sana, atau pilih bayar di kasir.",
        );
    }
    if (
      ["price_changed", "validation_failed", "store_closed"].includes(
        error.code,
      )
    ) {
      await loadCatalog()
        .then((loaded) => applyCatalog(loaded.info, loaded.catalog))
        .catch(() => {});
    }
  }

  // Membatalkan pesanan yang belum dibayar. Bila statusnya keburu berubah
  // (mis. pembayaran baru masuk), keadaan terbaru yang ditampilkan.
  async function cancel(order: TableOrder): Promise<boolean> {
    setBusy(true);
    try {
      const cancelled = await cancelOrder(order.id);
      epoch.current += 1;
      applyOrders(upsert(known.current, cancelled));
      return true;
    } catch (error) {
      notify(orderErrorMessage(error));
      await refreshOrders().catch(() => {});
      return false;
    } finally {
      setBusy(false);
    }
  }

  // "Periksa status pembayaran": antrekan rekonsiliasi DOKU lalu ambil status
  // terbaru. Polling tetap berjalan sampai pembayaran terkonfirmasi.
  async function refreshPayment(order: TableOrder) {
    if (!isDokuPayment(order)) return;
    setBusy(true);
    try {
      await refreshTableOrderPayment(order.id);
      await refreshOrders().catch(() => {});
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        await refreshOrders().catch(() => {});
        notify("Pesanan ini sudah tidak tersedia.");
      } else {
        notify(orderErrorMessage(error));
      }
    } finally {
      setBusy(false);
    }
  }

  // "Saya sudah bayar": hanya untuk QRIS statis legacy. Pesanan DOKU
  // dikonfirmasi webhook/rekonsiliasi, jadi payment-claim tidak boleh dipanggil.
  async function claim(order: TableOrder) {
    if (isDokuPayment(order)) return;
    setBusy(true);
    try {
      const claimed = await claimPayment(order.id);
      epoch.current += 1;
      setSelectedId(claimed.id);
      applyOrders(upsert(known.current, claimed));
      if (currentView.current !== "status") go("status", { replace: true });
    } catch (error) {
      notify(orderErrorMessage(error));
      await refreshOrders().catch(() => {});
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={s.shell}>
      {view === "meja" && (
        <Welcome
          table={table}
          active={active}
          onOpenActive={openActive}
          onStart={() => go("menu")}
        />
      )}
      {view === "menu" && (
        <MenuView
          {...ordering}
          active={active}
          onOpenActive={openActive}
          onBack={() => go("meja")}
          onCart={() => {
            setOrderError(null);
            go("pesanan");
          }}
          onAdd={(input, label) => {
            const result = addLine(cart, input, table.limits);
            update(() => result.cart);
            notify(
              result.added
                ? `${input.quantity}× ${label} masuk ke pesanan`
                : "Jumlahnya sudah mencapai batas. Panggil staf untuk pesanan besar.",
            );
          }}
        />
      )}
      {view === "pesanan" && (
        <CartView
          {...ordering}
          pending={orders.find(needsPayment)}
          busy={busy}
          canOrder={canOrder}
          error={orderError}
          fieldErrors={fieldErrors}
          onBack={() => go("menu")}
          onQuantity={(id, quantity) =>
            update((current) =>
              setQuantity(current, id, quantity, table.limits),
            )
          }
          onName={(name) => {
            setFieldErrors({});
            update((current) => ({ ...current, name }));
          }}
          onMethod={(method) => {
            setOrderError(null);
            update((current) => ({ ...current, method }));
          }}
          onResume={() => {
            const pending = orders.find(needsPayment);
            if (!pending) return;
            setSelectedId(pending.id);
            go("bayar", { replace: true });
          }}
          onSubmit={submit}
        />
      )}
      {view === "bayar" && (
        <PayView
          order={payOrder}
          busy={busy}
          onBack={() => go("pesanan", { replace: true })}
          onMenu={() => go("menu", { replace: true })}
          onClaim={claim}
          onRefresh={refreshPayment}
          onStatus={() => go("status", { replace: true })}
          onCancel={async (order, toCashier) => {
            if (!(await cancel(order))) return;
            if (toCashier) {
              update((current) => ({ ...current, method: "cashier" }));
              notify("Cara bayar diganti ke kasir");
            }
            go("pesanan", { replace: true });
          }}
        />
      )}
      {view === "status" && (
        <StatusView
          order={statusOrder}
          others={orders.filter((order) => order.id !== statusOrder?.id)}
          busy={busy}
          onSelect={setSelectedId}
          onMenu={() => go("menu")}
          onPay={() => {
            if (statusOrder) setSelectedId(statusOrder.id);
            go("bayar");
          }}
          onClaim={claim}
          onRefresh={refreshPayment}
          onCancel={cancel}
        />
      )}
      <p className={s.toast} role="status" aria-live="polite" hidden={!toast}>
        {toast}
      </p>
    </div>
  );
}
