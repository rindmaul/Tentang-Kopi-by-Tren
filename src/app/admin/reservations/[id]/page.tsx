"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { AdminReservationDetail } from "@/lib/api-types";
import {
  adminErrorMessage,
  cancelReservation,
  confirmReservation,
  getReservationDetail,
  reconcileReservation,
  recordRefund,
} from "@/lib/admin-client";
import { AdminShell } from "../../AdminShell";
import { fmtDate, fmtIDR } from "../../format";
import s from "../../admin.module.css";

export default function AdminReservationDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const [detail, setDetail] = useState<AdminReservationDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [refund, setRefund] = useState({
    amount: "",
    reference: "",
    reason: "",
  });

  function reload() {
    getReservationDetail(id)
      .then(setDetail)
      .catch((err) => setError(adminErrorMessage(err)));
  }

  useEffect(() => {
    let cancelled = false;
    getReservationDetail(id)
      .then((fresh) => {
        if (!cancelled) setDetail(fresh);
      })
      .catch((err) => {
        if (!cancelled) setError(adminErrorMessage(err));
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  async function run(action: () => Promise<unknown>, message: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      setNotice(message);
      reload();
      setReason("");
    } catch (err) {
      setError(adminErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const reservation = detail?.reservation;
  const version = reservation?.version ?? 0;
  const paymentId = reservation?.payment.attemptId;

  return (
    <AdminShell title="Detail reservasi">
      {error && <p className={s.error}>{error}</p>}
      {notice && <p className={s.notice}>{notice}</p>}
      {!detail || !reservation ? (
        <p className={s.muted}>Memuat…</p>
      ) : (
        <>
          <div className={s.card}>
            <div className={s.grid}>
              <div className={s.kv}>
                <dt>Kode</dt>
                <dd>{reservation.code}</dd>
              </div>
              <div className={s.kv}>
                <dt>Status</dt>
                <dd>{reservation.status}</dd>
              </div>
              <div className={s.kv}>
                <dt>Pembayaran</dt>
                <dd>{reservation.payment.status}</dd>
              </div>
              <div className={s.kv}>
                <dt>Jadwal</dt>
                <dd>{fmtDate(reservation.startAt)}</dd>
              </div>
              <div className={s.kv}>
                <dt>Tamu</dt>
                <dd>
                  {reservation.guestCount} · {reservation.tableLayout}
                </dd>
              </div>
              <div className={s.kv}>
                <dt>Total</dt>
                <dd>{fmtIDR(reservation.total)}</dd>
              </div>
              <div className={s.kv}>
                <dt>Pemesan</dt>
                <dd>
                  {reservation.customer?.name} · {reservation.customer?.email}
                </dd>
              </div>
              <div className={s.kv}>
                <dt>Versi</dt>
                <dd>{version}</dd>
              </div>
            </div>
          </div>

          <div className={s.card}>
            <h2>Tindakan</h2>
            <div className={s.row}>
              <label className={s.field} style={{ flex: 1 }}>
                Alasan (wajib untuk batal/konfirmasi)
                <input
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                />
              </label>
              <button
                type="button"
                className={s.ghost}
                disabled={busy}
                onClick={() =>
                  run(
                    () => reconcileReservation(id),
                    "Rekonsiliasi diantrekan.",
                  )
                }
              >
                Minta rekonsiliasi
              </button>
              {reservation.status === "payment_review" && (
                <button
                  type="button"
                  className={s.button}
                  disabled={busy || reason.trim().length < 5}
                  onClick={() =>
                    run(
                      () => confirmReservation(id, reason, version),
                      "Reservasi dikonfirmasi setelah bukti diverifikasi.",
                    )
                  }
                >
                  Konfirmasi pembayaran telaah
                </button>
              )}
              {reservation.status !== "cancelled" && (
                <button
                  type="button"
                  className={s.button + " " + s.danger}
                  disabled={busy || reason.trim().length < 5}
                  onClick={() =>
                    run(
                      () => cancelReservation(id, reason, version),
                      "Reservasi dibatalkan dan klaim dilepas.",
                    )
                  }
                >
                  Batalkan reservasi
                </button>
              )}
            </div>
          </div>

          {paymentId && reservation.payment.status === "paid" && (
            <div className={s.card}>
              <h2>Catat refund manual</h2>
              <p className={s.muted}>
                Catatan ini bukan bukti transfer bank; simpan referensi
                eksternal.
              </p>
              <div className={s.row}>
                <label className={s.field}>
                  Nominal
                  <input
                    type="number"
                    min={1}
                    value={refund.amount}
                    onChange={(event) =>
                      setRefund({ ...refund, amount: event.target.value })
                    }
                  />
                </label>
                <label className={s.field}>
                  Referensi eksternal
                  <input
                    value={refund.reference}
                    onChange={(event) =>
                      setRefund({ ...refund, reference: event.target.value })
                    }
                  />
                </label>
                <label className={s.field}>
                  Alasan
                  <input
                    value={refund.reason}
                    onChange={(event) =>
                      setRefund({ ...refund, reason: event.target.value })
                    }
                  />
                </label>
                <button
                  type="button"
                  className={s.button}
                  disabled={
                    busy ||
                    !refund.amount ||
                    !refund.reference.trim() ||
                    !refund.reason.trim()
                  }
                  onClick={() =>
                    run(
                      () =>
                        recordRefund(
                          paymentId,
                          Number(refund.amount),
                          refund.reference,
                          refund.reason,
                        ),
                      "Refund tercatat dengan audit.",
                    )
                  }
                >
                  Simpan refund
                </button>
              </div>
            </div>
          )}

          <div className={s.card}>
            <h2>Bukti pembayaran</h2>
            {detail.paymentEvents.length === 0 ? (
              <p className={s.muted}>Belum ada bukti.</p>
            ) : (
              <table className={s.table}>
                <thead>
                  <tr>
                    <th>Waktu</th>
                    <th>Sumber</th>
                    <th>Status</th>
                    <th>Nominal</th>
                    <th>Referensi</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.paymentEvents.map((event) => (
                    <tr key={event.id}>
                      <td>{fmtDate(event.observedAt)}</td>
                      <td>{event.source}</td>
                      <td>{event.status}</td>
                      <td>{fmtIDR(event.amount)}</td>
                      <td>{event.providerReference ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className={s.card}>
            <h2>Jejak audit</h2>
            {detail.audit.length === 0 ? (
              <p className={s.muted}>Belum ada aksi staf.</p>
            ) : (
              <table className={s.table}>
                <thead>
                  <tr>
                    <th>Waktu</th>
                    <th>Aktor</th>
                    <th>Aksi</th>
                    <th>Alasan</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.audit.map((entry, index) => (
                    <tr key={index}>
                      <td>{fmtDate(entry.at)}</td>
                      <td>{entry.actor}</td>
                      <td>{entry.action}</td>
                      <td>{entry.reason ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <Link className={s.ghost} href="/admin">
            Kembali ke daftar
          </Link>
        </>
      )}
    </AdminShell>
  );
}
