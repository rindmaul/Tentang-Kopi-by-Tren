"use client";

import { useEffect, useState } from "react";
import type { Block } from "@/lib/api-types";
import {
  adminErrorMessage,
  createBlock,
  deleteBlock,
  listBlocks,
} from "@/lib/admin-client";
import { AdminShell } from "../AdminShell";
import { fmtDate } from "../format";
import s from "../admin.module.css";

// datetime-local menghasilkan waktu lokal browser; server menerima RFC3339.
const toISO = (value: string) => new Date(value).toISOString();

export default function AdminBlocksPage() {
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [form, setForm] = useState({ start: "", end: "", reason: "" });
  const [busy, setBusy] = useState(false);

  function load() {
    listBlocks()
      .then((res) => setBlocks(res.blocks))
      .catch((err) => setError(adminErrorMessage(err)));
  }

  useEffect(() => {
    load();
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await createBlock(toISO(form.start), toISO(form.end), form.reason.trim());
      setNotice("Blokir dibuat dan klaim slot aktif.");
      setForm({ start: "", end: "", reason: "" });
      load();
    } catch (err) {
      setError(adminErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setBusy(true);
    setError(null);
    try {
      await deleteBlock(id);
      setNotice("Blokir dihapus dan klaim dilepas.");
      load();
    } catch (err) {
      setError(adminErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AdminShell title="Blokir jadwal">
      {error && <p className={s.error}>{error}</p>}
      {notice && <p className={s.notice}>{notice}</p>}

      <form className={s.card} onSubmit={submit}>
        <h2>Blokir rentang baru</h2>
        <div className={s.row}>
          <label className={s.field}>
            Mulai
            <input
              type="datetime-local"
              required
              value={form.start}
              onChange={(event) =>
                setForm({ ...form, start: event.target.value })
              }
            />
          </label>
          <label className={s.field}>
            Selesai
            <input
              type="datetime-local"
              required
              value={form.end}
              onChange={(event) =>
                setForm({ ...form, end: event.target.value })
              }
            />
          </label>
          <label className={s.field} style={{ flex: 1 }}>
            Alasan
            <input
              required
              value={form.reason}
              onChange={(event) =>
                setForm({ ...form, reason: event.target.value })
              }
            />
          </label>
          <button type="submit" className={s.button} disabled={busy}>
            Buat blokir
          </button>
        </div>
        <p className={s.muted}>
          Blokir memakai constraint yang sama dengan reservasi, jadi tidak bisa
          menimpa slot yang sudah dipesan.
        </p>
      </form>

      <div className={s.card}>
        <h2>Blokir aktif</h2>
        {blocks.length === 0 ? (
          <p className={s.muted}>Belum ada blokir.</p>
        ) : (
          <table className={s.table}>
            <thead>
              <tr>
                <th>Mulai</th>
                <th>Selesai</th>
                <th>Alasan</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {blocks.map((block) => (
                <tr key={block.id}>
                  <td>{fmtDate(block.startAt)}</td>
                  <td>{fmtDate(block.endAt)}</td>
                  <td>{block.reason}</td>
                  <td>
                    <button
                      type="button"
                      className={s.ghost}
                      disabled={busy}
                      onClick={() => remove(block.id)}
                    >
                      Hapus
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </AdminShell>
  );
}
