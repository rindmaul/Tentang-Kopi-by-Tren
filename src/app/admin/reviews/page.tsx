"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { PaymentReview } from "@/lib/api-types";
import { adminErrorMessage, listReviews } from "@/lib/admin-client";
import { AdminShell } from "../AdminShell";
import { fmtDate, fmtIDR } from "../format";
import s from "../admin.module.css";

export default function AdminReviewsPage() {
  const [items, setItems] = useState<PaymentReview[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listReviews()
      .then((res) => setItems(res.items))
      .catch((err) => setError(adminErrorMessage(err)));
  }, []);

  return (
    <AdminShell title="Telaah pembayaran">
      {error && <p className={s.error}>{error}</p>}
      <div className={s.card}>
        {items.length === 0 ? (
          <p className={s.muted}>Tidak ada pembayaran yang menunggu telaah.</p>
        ) : (
          <table className={s.table}>
            <thead>
              <tr>
                <th>Kode</th>
                <th>Nominal</th>
                <th>Alasan</th>
                <th>Dibuka</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>{item.reservationCode}</td>
                  <td>{fmtIDR(item.amount)}</td>
                  <td>{item.reason}</td>
                  <td>{fmtDate(item.createdAt)}</td>
                  <td>
                    <Link href={"/admin/reservations/" + item.reservationId}>
                      Buka detail
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <p className={s.muted}>
        Konfirmasi hanya bisa dilakukan bila bukti sukses terverifikasi dan slot
        berhasil diambil ulang.
      </p>
    </AdminShell>
  );
}
