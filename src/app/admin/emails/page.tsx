"use client";

import { useEffect, useState } from "react";
import type { EmailFailure } from "@/lib/api-types";
import {
  adminErrorMessage,
  listEmailFailures,
  retryNotification,
} from "@/lib/admin-client";
import { AdminShell } from "../AdminShell";
import s from "../admin.module.css";

export default function AdminEmailsPage() {
  const [items, setItems] = useState<EmailFailure[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  function load() {
    listEmailFailures()
      .then((res) => setItems(res.items))
      .catch((err) => setError(adminErrorMessage(err)));
  }

  useEffect(() => {
    load();
  }, []);

  async function retry(id: string) {
    setBusy(id);
    setError(null);
    setNotice(null);
    try {
      await retryNotification(id);
      setNotice("Email dijadwalkan ulang dan tercatat di audit.");
      load();
    } catch (err) {
      setError(adminErrorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <AdminShell title="Email gagal">
      {error && <p className={s.error}>{error}</p>}
      {notice && <p className={s.notice}>{notice}</p>}
      <div className={s.card}>
        {items.length === 0 ? (
          <p className={s.muted}>Tidak ada email gagal.</p>
        ) : (
          <table className={s.table}>
            <thead>
              <tr>
                <th>Penerima</th>
                <th>Template</th>
                <th>Percobaan</th>
                <th>Error terakhir</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>{item.recipientKind}</td>
                  <td>{item.templateVersion}</td>
                  <td>{item.attempts}</td>
                  <td>{item.lastError || "—"}</td>
                  <td>
                    <button
                      type="button"
                      className={s.ghost}
                      disabled={busy === item.id}
                      onClick={() => retry(item.id)}
                    >
                      {busy === item.id ? "Mengantre…" : "Kirim ulang"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <p className={s.muted}>
        Pengiriman email sendiri baru aktif pada fase notifikasi; tombol ini
        mengantrekan job yang tercatat.
      </p>
    </AdminShell>
  );
}
