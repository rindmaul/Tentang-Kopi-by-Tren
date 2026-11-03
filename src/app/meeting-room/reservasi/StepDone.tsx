"use client";

import { useRef, useState } from "react";
import {
  CalendarPlusIcon,
  CheckIcon,
  DownloadSimpleIcon,
  ShareNetworkIcon,
} from "@phosphor-icons/react";
import type { Reservation, Site } from "@/lib/api-types";
import { formatIDR } from "@/lib/reservation-client";
import {
  calendarFile,
  jakartaDateISO,
  jakartaTime,
  shortDate,
} from "@/lib/reservation-draft";
import { QrImage } from "./QrImage";
import { Steps } from "./parts";
import s from "./reservasi.module.css";

function shareText(reservation: Reservation) {
  return [
    `Reservasi Tentang Kopi by TREN — ${reservation.code}`,
    `${shortDate(jakartaDateISO(reservation.startAt))} · ${jakartaTime(
      reservation.startAt,
      { hour: "2-digit", minute: "2-digit" },
    )} WIB`,
    `${reservation.guestCount} tamu · ${reservation.tableLayout}`,
    `Total ${formatIDR(reservation.total)}`,
  ].join("\n");
}

export function StepDone({
  reservation,
  site,
  onRestart,
}: {
  reservation: Reservation;
  site: Site | null;
  onRestart: () => void;
}) {
  const ticket = useRef<HTMLDivElement>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function downloadCalendar() {
    const address = site?.address ?? "";
    const blob = new Blob([calendarFile(reservation, address)], {
      type: "text/calendar;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `reservasi-${reservation.code}.ics`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function share() {
    const text = shareText(reservation);
    try {
      if (navigator.share) {
        await navigator.share({ title: "Reservasi Tentang Kopi", text });
        return;
      }
      await navigator.clipboard.writeText(text);
      setNotice("Ringkasan reservasi disalin.");
    } catch {
      setNotice("Tidak bisa membagikan otomatis.");
    }
  }

  async function downloadTicket() {
    if (!ticket.current || busy) return;
    setBusy(true);
    try {
      const { toPng } = await import("html-to-image");
      const dataUrl = await toPng(ticket.current, {
        pixelRatio: 2,
        cacheBust: true,
        backgroundColor: "#14110d",
      });
      const link = document.createElement("a");
      link.href = dataUrl;
      link.download = `e-ticket-${reservation.code}.png`;
      link.click();
      setNotice("E-ticket berhasil diunduh.");
    } catch {
      setNotice("Gagal mengunduh e-ticket. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  const schedule = `${jakartaTime(reservation.startAt, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  })} · ${jakartaTime(reservation.startAt, {
    hour: "2-digit",
    minute: "2-digit",
  })}–${jakartaTime(reservation.endAt, {
    hour: "2-digit",
    minute: "2-digit",
  })} WIB`;

  return (
    <div className={s.done}>
      <Steps current="done" />
      <header>
        <span className={s.doneIcon} aria-hidden="true">
          <CheckIcon size={32} weight="bold" />
        </span>
        <h1 id="reservasi-step" tabIndex={-1}>
          Reservasi terkonfirmasi
        </h1>
        <span className={s.rule} aria-hidden="true" />
        <p>
          Pembayaran sudah diverifikasi server. Tunjukkan kode ini saat datang.
        </p>
      </header>

      <div className={s.split}>
        <div className={s.main}>
          <article className={s.ticket} ref={ticket}>
            <div className={s.ticketQr}>
              <div>
                <QrImage
                  value={reservation.code}
                  alt={`Kode check-in ${reservation.code}`}
                  size={200}
                />
              </div>
              <span>Tunjukkan ke kasir saat datang</span>
            </div>
            <div className={s.ticketBody}>
              <div>
                <p className={s.eyebrow}>KODE RESERVASI</p>
                <strong className={s.code}>{reservation.code}</strong>
              </div>
              <span className={s.divider} aria-hidden="true" />
              <dl className={s.summary}>
                <div>
                  <dt>Jadwal</dt>
                  <dd>{schedule}</dd>
                </div>
                <div>
                  <dt>Tamu</dt>
                  <dd>
                    {reservation.guestCount} orang · {reservation.tableLayout}
                  </dd>
                </div>
                <div>
                  <dt>Paket</dt>
                  <dd>
                    {reservation.package.includedDrinks} minuman ·{" "}
                    {reservation.package.includedPlatters} platter
                  </dd>
                </div>
                <div>
                  <dt>Total dibayar</dt>
                  <dd>{formatIDR(reservation.total)}</dd>
                </div>
              </dl>
              <p className={s.meta}>
                Status email: {reservation.notifications.emailStatus}
              </p>
            </div>
          </article>
        </div>

        <aside className={s.card} aria-label="Aksi tiket">
          <p className={s.eyebrow}>TIKET ANDA</p>
          <div className={s.ticketActions}>
            <button
              type="button"
              className={s.primary}
              onClick={downloadCalendar}
            >
              <CalendarPlusIcon size={18} aria-hidden="true" /> Simpan ke
              kalender
            </button>
            <button type="button" className={s.ghost} onClick={share}>
              <ShareNetworkIcon size={18} aria-hidden="true" /> Bagikan ke tamu
            </button>
            <button
              type="button"
              className={s.ghost}
              onClick={downloadTicket}
              disabled={busy}
            >
              <DownloadSimpleIcon size={18} aria-hidden="true" /> Unduh e-ticket
            </button>
            <button type="button" className={s.ghost} onClick={onRestart}>
              Buat reservasi baru
            </button>
          </div>
          {notice && (
            <p className={s.notice} role="status">
              {notice}
            </p>
          )}
          <p className={s.small}>
            Masuk lewat kedai Tentang Kopi, lalu naik ke lantai meeting.
          </p>
        </aside>
      </div>
    </div>
  );
}
