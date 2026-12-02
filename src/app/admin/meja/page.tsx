"use client";

import Image from "next/image";
import { useEffect, useState, useSyncExternalStore } from "react";
import { PrinterIcon } from "@phosphor-icons/react";
import { QrCode } from "@/components/QrCode";
import type { AdminDiningTable } from "@/lib/api-types";
import {
  adminErrorMessage,
  createDiningTables,
  listDiningTables,
  rotateDiningTableToken,
  updateDiningTable,
} from "@/lib/admin-client";
import { AdminShell } from "../AdminShell";
import admin from "../admin.module.css";
import s from "./meja.module.css";

const noop = () => () => {};
const useOrigin = () =>
  useSyncExternalStore(
    noop,
    () => window.location.origin,
    () => "",
  );

const isLocal = (origin: string) =>
  /^https?:\/\/(localhost|127\.|\[::1\])/.test(origin);

const orderUrl = (origin: string, table: AdminDiningTable) =>
  `${origin}/meja/${table.token}`;

function AreaField({
  table,
  busy,
  onSave,
}: {
  table: AdminDiningTable;
  busy: boolean;
  onSave: (area: string) => void;
}) {
  const [area, setArea] = useState(table.area);
  return (
    <form
      className={s.area}
      onSubmit={(event) => {
        event.preventDefault();
        onSave(area.trim());
      }}
    >
      <input
        value={area}
        maxLength={40}
        placeholder="Mis. Outdoor"
        aria-label={`Area ${table.label}`}
        onChange={(event) => setArea(event.target.value)}
      />
      {area.trim() !== table.area && (
        <button type="submit" className={admin.ghost} disabled={busy}>
          Simpan
        </button>
      )}
    </form>
  );
}

function QrCard({
  table,
  origin,
}: {
  table: AdminDiningTable;
  origin: string;
}) {
  return (
    <article className={s.card}>
      <p className={s.cardBrand}>
        <Image
          src="/images/hero/logo-badge.webp"
          alt=""
          width={40}
          height={40}
          loading="eager"
        />
        <span>
          Tentang Kopi
          <br />
          by TREN
        </span>
      </p>
      <p className={s.cardLabel}>Meja</p>
      <p className={s.cardNumber}>{String(table.number).padStart(2, "0")}</p>
      <QrCode
        className={s.cardQr}
        value={orderUrl(origin, table)}
        alt={`QR untuk memesan dari ${table.label}`}
      />
      <p className={s.cardTitle}>Scan untuk pesan</p>
      <p className={s.cardText}>Pesan dan bayar dari HP. Kami antar ke meja.</p>
      {table.area && <p className={s.cardArea}>{table.area}</p>}
    </article>
  );
}

export default function AdminTablesPage() {
  const origin = useOrigin();
  const [tables, setTables] = useState<AdminDiningTable[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ from: "1", to: "10", area: "" });
  const [rotating, setRotating] = useState<string | null>(null);
  const [skipped, setSkipped] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    listDiningTables()
      .then((response) => {
        if (!cancelled) setTables(response.tables);
      })
      .catch((err) => {
        if (!cancelled) setError(adminErrorMessage(err));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function attempt(work: () => Promise<void>) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await work();
    } catch (err) {
      setError(adminErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const replace = (table: AdminDiningTable) =>
    setTables((current) =>
      (current ?? []).map((entry) => (entry.id === table.id ? table : entry)),
    );

  const create = () =>
    attempt(async () => {
      const before = tables?.length ?? 0;
      const response = await createDiningTables(
        Number(form.from),
        Number(form.to),
        form.area.trim(),
      );
      setTables(response.tables);
      setNotice(`${response.tables.length - before} meja ditambahkan.`);
    });

  const active = (tables ?? []).filter((table) => table.active);
  const printing = active.filter((table) => !skipped.includes(table.id));

  return (
    <AdminShell title="Meja & QR">
      <div className={s.screen}>
        {error && <p className={admin.error}>{error}</p>}
        {notice && <p className={admin.notice}>{notice}</p>}

        <form
          className={admin.card}
          onSubmit={(event) => {
            event.preventDefault();
            void create();
          }}
        >
          <h2>Tambah meja</h2>
          <div className={admin.row}>
            <label className={admin.field}>
              Dari nomor
              <input
                type="number"
                min={1}
                max={999}
                required
                value={form.from}
                onChange={(event) =>
                  setForm({ ...form, from: event.target.value })
                }
              />
            </label>
            <label className={admin.field}>
              Sampai nomor
              <input
                type="number"
                min={1}
                max={999}
                required
                value={form.to}
                onChange={(event) =>
                  setForm({ ...form, to: event.target.value })
                }
              />
            </label>
            <label className={admin.field}>
              Area (opsional)
              <input
                maxLength={40}
                placeholder="Mis. Outdoor"
                value={form.area}
                onChange={(event) =>
                  setForm({ ...form, area: event.target.value })
                }
              />
            </label>
            <button type="submit" className={admin.button} disabled={busy}>
              Tambah meja
            </button>
          </div>
          <p className={admin.muted}>
            Nomor yang sudah ada dilewati, jadi QR yang sudah dicetak tetap
            berlaku. Paling banyak 100 meja sekali tambah.
          </p>
        </form>

        <div className={admin.card}>
          <div className={s.listHead}>
            <h2>Daftar meja</h2>
            <button
              type="button"
              className={`${admin.button} ${s.print}`}
              disabled={printing.length === 0}
              onClick={() => window.print()}
            >
              <PrinterIcon size={18} aria-hidden="true" />
              Cetak {printing.length} QR
            </button>
          </div>
          {isLocal(origin) && (
            <p className={s.warning}>
              Halaman ini dibuka dari {origin}. QR yang dicetak sekarang hanya
              bisa dibuka di komputer ini; cetak dari alamat situs yang
              sebenarnya.
            </p>
          )}
          {tables === null ? (
            !error && <p className={admin.muted}>Memuat meja…</p>
          ) : tables.length === 0 ? (
            <p className={admin.muted}>
              Belum ada meja. Tambahkan dulu di atas, lalu cetak QR-nya.
            </p>
          ) : (
            <div className={s.scroll}>
              <table className={admin.table}>
                <thead>
                  <tr>
                    <th>Cetak</th>
                    <th>Meja</th>
                    <th>Area</th>
                    <th>Status</th>
                    <th>Tautan</th>
                    <th>QR</th>
                  </tr>
                </thead>
                <tbody>
                  {tables.map((table) => (
                    <tr key={table.id} data-off={!table.active || undefined}>
                      <td>
                        <input
                          type="checkbox"
                          className={s.check}
                          aria-label={`Cetak QR ${table.label}`}
                          disabled={!table.active}
                          checked={table.active && !skipped.includes(table.id)}
                          onChange={(event) =>
                            setSkipped(
                              event.target.checked
                                ? skipped.filter((id) => id !== table.id)
                                : [...skipped, table.id],
                            )
                          }
                        />
                      </td>
                      <td>
                        <strong>{table.label}</strong>
                      </td>
                      <td>
                        <AreaField
                          key={table.area}
                          table={table}
                          busy={busy}
                          onSave={(area) =>
                            attempt(async () =>
                              replace(
                                await updateDiningTable(table.id, { area }),
                              ),
                            )
                          }
                        />
                      </td>
                      <td>
                        <button
                          type="button"
                          className={admin.ghost}
                          disabled={busy}
                          aria-pressed={table.active}
                          onClick={() =>
                            attempt(async () =>
                              replace(
                                await updateDiningTable(table.id, {
                                  active: !table.active,
                                }),
                              ),
                            )
                          }
                        >
                          {table.active ? "Aktif" : "Nonaktif"}
                        </button>
                      </td>
                      <td>
                        {table.active && (
                          <a
                            href={orderUrl(origin, table)}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Buka
                          </a>
                        )}
                      </td>
                      <td>
                        {rotating === table.id ? (
                          <div className={s.confirm}>
                            <p>QR lama {table.label} langsung tidak berlaku.</p>
                            <button
                              type="button"
                              className={admin.ghost}
                              onClick={() => setRotating(null)}
                            >
                              Tidak jadi
                            </button>
                            <button
                              type="button"
                              className={`${admin.button} ${admin.danger}`}
                              disabled={busy}
                              onClick={() =>
                                attempt(async () => {
                                  replace(
                                    await rotateDiningTableToken(table.id),
                                  );
                                  setRotating(null);
                                  setNotice(
                                    `QR ${table.label} diganti. Cetak ulang kartunya.`,
                                  );
                                })
                              }
                            >
                              Ganti QR
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className={admin.ghost}
                            onClick={() => setRotating(table.id)}
                          >
                            Ganti QR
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
      </div>

      {origin && printing.length > 0 && (
        <section className={s.sheet} aria-label="Pratinjau kartu QR">
          <h2 className={s.sheetTitle}>Pratinjau cetak</h2>
          <div className={s.cards}>
            {printing.map((table) => (
              <QrCard key={table.token} table={table} origin={origin} />
            ))}
          </div>
        </section>
      )}
    </AdminShell>
  );
}
