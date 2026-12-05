"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { AdminReservationSummary } from "@/lib/api-types";
import { adminErrorMessage, listReservations } from "@/lib/admin-client";
import { AdminShell } from "./AdminShell";
import { fmtDate, fmtIDR } from "./format";
import s from "./admin.module.css";

const statuses = [
  "awaiting_payment",
  "confirmed",
  "expired",
  "payment_failed",
  "payment_review",
  "cancelled",
];

export default function AdminReservationsPage() {
  const [date, setDate] = useState("");
  const [status, setStatus] = useState("");
  const [items, setItems] = useState<AdminReservationSummary[]>([]);
  const [next, setNext] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  function load(cursor?: string, append = false) {
    setLoading(true);
    setError(null);
    listReservations({ date, status, cursor, limit: 25 })
      .then((res) => {
        setItems((current) =>
          append ? [...current, ...res.items] : res.items,
        );
        setNext(res.nextCursor ?? "");
      })
      .catch((err) => setError(adminErrorMessage(err)))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    let cancelled = false;
    listReservations({ limit: 25 })
      .then((res) => {
        if (cancelled) return;
        setItems(res.items);
        setNext(res.nextCursor ?? "");
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(adminErrorMessage(err));
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <AdminShell title="Reservasi">
      <form
        className={s.card}
        onSubmit={(event) => {
          event.preventDefault();
          load();
        }}
      >
        <div className={s.row}>
          <label className={s.field}>
            Tanggal (Jakarta)
            <input
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          </label>
          <label className={s.field}>
            Status
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="">Semua</option>
              {statuses.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className={s.button} disabled={loading}>
            Terapkan filter
          </button>
        </div>
        {error && <p className={s.error}>{error}</p>}
      </form>

      <div className={s.card}>
        {loading && items.length === 0 ? (
          <p className={s.muted}>Memuat reservasi…</p>
        ) : items.length === 0 ? (
          <p className={s.muted}>Tidak ada reservasi pada filter ini.</p>
        ) : (
          <table className={s.table}>
            <thead>
              <tr>
                <th>Kode</th>
                <th>Jadwal</th>
                <th>Tamu</th>
                <th>Total</th>
                <th>Status</th>
                <th>Pembayaran</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <Link href={"/admin/reservations/" + item.id}>
                      {item.code}
                    </Link>
                  </td>
                  <td>{fmtDate(item.startAt)}</td>
                  <td>{item.customerName}</td>
                  <td>{fmtIDR(item.total)}</td>
                  <td>
                    <span className={s.badge}>{item.status}</span>
                  </td>
                  <td>{item.paymentStatus}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {next && (
          <button
            type="button"
            className={s.ghost}
            onClick={() => load(next, true)}
            disabled={loading}
          >
            Muat berikutnya
          </button>
        )}
      </div>
    </AdminShell>
  );
}
