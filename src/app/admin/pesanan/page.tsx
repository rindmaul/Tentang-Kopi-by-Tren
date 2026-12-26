"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BellRingingIcon, BellSlashIcon } from "@phosphor-icons/react";
import type { AdminTableOrder } from "@/lib/api-types";
import {
  adminErrorMessage,
  cancelTableOrder,
  confirmTableOrderPayment,
  isUnauthorized,
  listTableOrders,
  markTableOrderPaymentMissing,
  refundTableOrder,
  setTableOrderStatus,
} from "@/lib/admin-client";
import { isDokuPayment, lineName, statusLabel } from "@/lib/order-status";
import { usePolling } from "@/lib/use-polling";
import { AdminShell } from "../AdminShell";
import { fmtDate, fmtIDR } from "../format";
import admin from "../admin.module.css";
import { QrisCheck } from "./QrisCheck";
import { Ticket, type TicketAction } from "./Ticket";
import s from "./pesanan.module.css";

const LANES: {
  id: string;
  label: string;
  empty: string;
  statuses: AdminTableOrder["status"][];
}[] = [
  {
    id: "masuk",
    label: "Masuk",
    empty: "Belum ada pesanan baru.",
    statuses: ["awaiting_cashier", "queued"],
  },
  {
    id: "dibuat",
    label: "Dibuat",
    empty: "Tidak ada yang sedang dibuat.",
    statuses: ["preparing"],
  },
  {
    id: "diantar",
    label: "Diantar",
    empty: "Tidak ada yang sedang diantar.",
    statuses: ["delivering"],
  },
];

const clock = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  hour: "2-digit",
  minute: "2-digit",
});

/** Bunyi pendek untuk pesanan baru. Browser butuh satu ketukan dulu. */
function useChime() {
  const [enabled, setEnabled] = useState(false);
  const context = useRef<AudioContext | null>(null);

  const ring = useCallback(() => {
    const audio = context.current;
    if (!audio) return;
    void audio.resume();
    [880, 1175].forEach((frequency, index) => {
      const at = audio.currentTime + index * 0.16;
      const tone = audio.createOscillator();
      const volume = audio.createGain();
      tone.frequency.value = frequency;
      volume.gain.setValueAtTime(0.0001, at);
      volume.gain.exponentialRampToValueAtTime(0.25, at + 0.02);
      volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.28);
      tone.connect(volume).connect(audio.destination);
      tone.start(at);
      tone.stop(at + 0.3);
    });
  }, []);

  useEffect(() => () => void context.current?.close(), []);

  const toggle = useCallback(() => {
    if (enabled) {
      setEnabled(false);
      return;
    }
    context.current ??= new AudioContext();
    setEnabled(true);
    ring();
  }, [enabled, ring]);

  return { enabled, toggle, ring };
}

const run = (order: AdminTableOrder, action: TicketAction) => {
  switch (action.kind) {
    case "pay":
      return confirmTableOrderPayment(order.id, order.version);
    case "missing":
      return markTableOrderPaymentMissing(order.id, order.version);
    case "status":
      return setTableOrderStatus(order.id, action.to, order.version);
    case "cancel":
      return cancelTableOrder(order.id, action.reason, order.version);
    case "refund":
      return refundTableOrder(order.id, action.reference, order.version);
  }
};

/** Yang layak berbunyi: bukan pesanan lama yang dibuka lagi dari riwayat. */
const isIncoming = (order: AdminTableOrder) =>
  LANES[0].statuses.includes(order.status);

/**
 * QRIS yang belum lunas: QRIS DOKU yang belum tercatat otomatis (fallback
 * kasir) atau QRIS statis legacy yang dicocokkan dengan aplikasi merchant.
 * Pesanan yang belum diklaim ikut tampil karena uangnya bisa masuk lebih dulu.
 */
const needsCheck = (order: AdminTableOrder) =>
  order.paymentMethod === "qris" &&
  (order.status === "payment_review" || order.status === "awaiting_payment");

/**
 * Yang perlu ditinjau dulu (payment_review), lalu QRIS statis yang belum
 * ditemukan, lalu yang belum bayar.
 */
const checkRank = (order: AdminTableOrder) =>
  order.status === "payment_review"
    ? 0
    : order.payment?.state === "missing"
      ? 1
      : 2;

const checkSince = (order: AdminTableOrder) =>
  Date.parse(
    order.status === "payment_review"
      ? (order.payment?.claimedAt ?? order.payment?.paidAt ?? order.createdAt)
      : order.createdAt,
  );

const onBoard = (order: AdminTableOrder) =>
  LANES.some((lane) => lane.statuses.includes(order.status)) ||
  needsCheck(order) ||
  (order.refundRequired && !order.refundedAt);

function Board() {
  const [orders, setOrders] = useState<AdminTableOrder[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string[]>([]);
  const [now, setNow] = useState(0);
  const known = useRef<Map<string, AdminTableOrder["status"]> | null>(null);
  const offset = useRef(0);
  // Bertambah setiap ada aksi; daftar yang diminta sebelum itu sudah basi.
  const epoch = useRef(0);
  const { enabled, toggle, ring } = useChime();
  const chime = useRef(false);

  useEffect(() => {
    chime.current = enabled;
  }, [enabled]);

  const load = useCallback(async () => {
    const started = epoch.current;
    try {
      const response = await listTableOrders("active");
      if (started !== epoch.current) return;
      offset.current = Date.parse(response.serverTime) - Date.now();
      setNow(Date.now() + offset.current);
      const before = known.current;
      // Berbunyi untuk pesanan baru di lajur Masuk dan untuk pembayaran QRIS
      // yang masuk ke payment_review (klaim pelanggan atau pembayaran DOKU).
      const arrived = before
        ? response.orders.filter((order) => {
            const was = before.get(order.id);
            if (order.status === "payment_review")
              return was !== "payment_review";
            return was === undefined && isIncoming(order);
          })
        : [];
      known.current = new Map(
        response.orders.map((order) => [order.id, order.status]),
      );
      setOrders(response.orders);
      setError(null);
      setSignedOut(false);
      if (arrived.length > 0) {
        setFresh(arrived.map((order) => order.id));
        if (chime.current) ring();
      }
    } catch (err) {
      if (isUnauthorized(err)) setSignedOut(true);
      else setError("Layar belum terhubung ke server. Mencoba lagi…");
      throw err;
    }
  }, [ring]);

  useEffect(() => {
    const first = setTimeout(() => void load().catch(() => {}), 0);
    const timer = setInterval(
      () => setNow(Date.now() + offset.current),
      15_000,
    );
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [load]);
  // Tetap memantau saat tab di belakang supaya bunyinya tidak terlewat.
  usePolling(load, !signedOut, 5000, true);

  // Sorotan pesanan baru padam sendiri.
  useEffect(() => {
    if (fresh.length === 0) return;
    const timer = setTimeout(() => setFresh([]), 8000);
    return () => clearTimeout(timer);
  }, [fresh]);

  async function act(order: AdminTableOrder, action: TicketAction) {
    setBusyId(order.id);
    setError(null);
    try {
      const updated = await run(order, action);
      epoch.current += 1;
      setOrders((current) =>
        (current ?? [])
          .map((entry) => (entry.id === updated.id ? updated : entry))
          .filter(onBoard),
      );
    } catch (err) {
      const message = adminErrorMessage(err);
      // Layar lain mungkin sudah memindahkan pesanan ini lebih dulu.
      await load().catch(() => {});
      setError(`Pesanan #${order.displayNo}: ${message}`);
    } finally {
      setBusyId(null);
    }
  }

  const refunds = useMemo(
    () => (orders ?? []).filter((order) => order.status === "cancelled"),
    [orders],
  );
  const checks = useMemo(
    () =>
      (orders ?? [])
        .filter(needsCheck)
        .sort(
          (a, b) =>
            checkRank(a) - checkRank(b) || checkSince(a) - checkSince(b),
        ),
    [orders],
  );
  const newest = (orders ?? []).filter((order) => fresh.includes(order.id));
  const claims = newest.filter((order) => order.status === "payment_review");
  const created = newest.filter((order) => order.status !== "payment_review");

  return (
    <section className={s.board} aria-labelledby="judul-pesanan">
      <header className={s.head}>
        <div>
          <p>Kasir dan bar</p>
          <h2 id="judul-pesanan">Pesanan masuk</h2>
        </div>
        <div className={s.tools}>
          <button type="button" onClick={toggle} aria-pressed={enabled}>
            {enabled ? (
              <BellRingingIcon size={18} aria-hidden="true" />
            ) : (
              <BellSlashIcon size={18} aria-hidden="true" />
            )}
            {enabled ? "Bunyi menyala" : "Nyalakan bunyi"}
          </button>
          <span className={s.clock}>{now ? clock.format(now) : "--.--"}</span>
        </div>
      </header>

      {signedOut && (
        <p className={s.alert} role="alert">
          Sesi staf berakhir. <Link href="/admin/login">Login lagi</Link> supaya
          pesanan baru terlihat.
        </p>
      )}
      {error && (
        <p className={s.alert} role="alert">
          {error}
        </p>
      )}
      <div aria-live="polite">
        {claims.length > 0 && (
          <p className={s.flash}>
            {claims.some(isDokuPayment)
              ? "Perlu dicek QRIS: "
              : "Minta dicek QRIS: "}
            {claims
              .map(
                (order) =>
                  `${order.table.label} · #${order.displayNo} · ${fmtIDR(order.total)}`,
              )
              .join(", ")}
          </p>
        )}
        {created.length > 0 && (
          <p className={s.flash}>
            Pesanan baru:{" "}
            {created
              .map((order) => `${order.table.label} · #${order.displayNo}`)
              .join(", ")}
          </p>
        )}
      </div>

      {orders === null ? (
        <p className={s.empty}>Memuat pesanan…</p>
      ) : (
        <>
          <section className={s.check} aria-labelledby="lajur-cek">
            <div className={s.checkHead}>
              <h3 id="lajur-cek">
                Cek QRIS <span>{checks.length}</span>
              </h3>
              <p>
                QRIS DOKU biasanya tercatat otomatis. Kalau belum masuk,
                cocokkan nominal dan jam di aplikasi merchant; screenshot dari
                pelanggan bukan bukti.
              </p>
            </div>
            {checks.length === 0 ? (
              <p className={s.empty}>Tidak ada QRIS yang perlu dicek.</p>
            ) : (
              <div className={s.checkList}>
                {checks.map((order) => (
                  <QrisCheck
                    key={order.id}
                    order={order}
                    same={checks.filter(
                      (other) =>
                        other.id !== order.id && other.total === order.total,
                    )}
                    now={now}
                    fresh={fresh.includes(order.id)}
                    busy={busyId === order.id}
                    onAction={act}
                  />
                ))}
              </div>
            )}
          </section>
          <div className={s.lanes}>
            {LANES.map((lane) => {
              const items = orders.filter((order) =>
                lane.statuses.includes(order.status),
              );
              return (
                <section key={lane.id} aria-labelledby={`lajur-${lane.id}`}>
                  <h3 id={`lajur-${lane.id}`}>
                    {lane.label} <span>{items.length}</span>
                  </h3>
                  {items.length === 0 && (
                    <p className={s.empty}>{lane.empty}</p>
                  )}
                  {items.map((order) => (
                    <Ticket
                      key={order.id}
                      order={order}
                      now={now}
                      fresh={fresh.includes(order.id)}
                      busy={busyId === order.id}
                      onAction={act}
                    />
                  ))}
                </section>
              );
            })}
          </div>
          {refunds.length > 0 && (
            <section className={s.refunds} aria-labelledby="judul-refund">
              <h3 id="judul-refund">
                Perlu dikembalikan uangnya <span>{refunds.length}</span>
              </h3>
              <div>
                {refunds.map((order) => (
                  <Ticket
                    key={order.id}
                    order={order}
                    now={now}
                    fresh={false}
                    busy={busyId === order.id}
                    onAction={act}
                  />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </section>
  );
}

const summary = (order: AdminTableOrder) =>
  order.lines
    .map((line) => {
      const { name, serving } = lineName(line);
      return `${line.quantity}× ${name}${serving ? ` (${serving})` : ""}`;
    })
    .join(", ");

function History() {
  const [date, setDate] = useState("");
  const [orders, setOrders] = useState<AdminTableOrder[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listTableOrders("history", date || undefined)
      .then((response) => {
        if (cancelled) return;
        setOrders(response.orders);
        setError(null);
      })
      .catch((err) => {
        if (!cancelled) setError(adminErrorMessage(err));
      });
    return () => {
      cancelled = true;
    };
  }, [date]);

  async function reopen(order: AdminTableOrder) {
    setBusyId(order.id);
    setError(null);
    try {
      await setTableOrderStatus(order.id, "delivering", order.version);
      setOrders((current) =>
        (current ?? []).filter((entry) => entry.id !== order.id),
      );
    } catch (err) {
      setError(adminErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  const completed = (orders ?? []).filter(
    (order) => order.status === "completed",
  );

  return (
    <div className={admin.card}>
      <div className={admin.row}>
        <label className={admin.field}>
          Tanggal (kosong = hari ini)
          <input
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
        </label>
        <p className={admin.muted}>
          {completed.length} pesanan selesai ·{" "}
          {fmtIDR(completed.reduce((sum, order) => sum + order.total, 0))}
        </p>
      </div>
      {error && <p className={admin.error}>{error}</p>}
      {orders === null ? (
        <p className={admin.muted}>Memuat riwayat…</p>
      ) : orders.length === 0 ? (
        <p className={admin.muted}>Belum ada pesanan yang berakhir.</p>
      ) : (
        <div className={s.scroll}>
          <table className={admin.table}>
            <thead>
              <tr>
                <th>No.</th>
                <th>Meja</th>
                <th>Nama</th>
                <th>Isi</th>
                <th>Total</th>
                <th>Bayar</th>
                <th>Status</th>
                <th>Waktu</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr key={order.id}>
                  <td>#{order.displayNo}</td>
                  <td>{order.table.label}</td>
                  <td>{order.customerName}</td>
                  <td>{summary(order)}</td>
                  <td>{fmtIDR(order.total)}</td>
                  <td>{order.paymentMethod === "qris" ? "QRIS" : "Kasir"}</td>
                  <td>
                    <span className={admin.badge}>
                      {statusLabel(order.status)}
                    </span>
                    {order.cancelReason && (
                      <p className={admin.muted}>{order.cancelReason}</p>
                    )}
                    {order.refundedAt && (
                      <p className={admin.muted}>
                        Uang kembali: {order.refundReference}
                      </p>
                    )}
                  </td>
                  <td>{fmtDate(order.createdAt)}</td>
                  <td>
                    {order.status === "completed" && (
                      <button
                        type="button"
                        className={admin.ghost}
                        disabled={busyId === order.id}
                        onClick={() => reopen(order)}
                      >
                        Buka lagi
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function AdminTableOrdersPage() {
  const [tab, setTab] = useState<"active" | "history">("active");
  return (
    <AdminShell title="Pesanan meja" wide>
      <div className={s.tabs} role="group" aria-label="Tampilan pesanan">
        <button
          type="button"
          aria-pressed={tab === "active"}
          onClick={() => setTab("active")}
        >
          Berjalan
        </button>
        <button
          type="button"
          aria-pressed={tab === "history"}
          onClick={() => setTab("history")}
        >
          Riwayat
        </button>
      </div>
      {tab === "active" ? <Board /> : <History />}
    </AdminShell>
  );
}
