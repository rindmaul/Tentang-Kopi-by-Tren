"use client";

import { useRef, useState } from "react";
import {
  CalendarPlusIcon,
  CheckIcon,
  ChatCircleIcon,
  DownloadSimpleIcon,
  ShareNetworkIcon,
} from "@phosphor-icons/react";
import { WHATSAPP_CONTACT_URL } from "@/content/contact";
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
  const customerName = reservation.customer?.name?.trim() || "";
  return [
    `Reservasi Tentang Kopi by TREN — ${reservation.code}`,
    `${shortDate(jakartaDateISO(reservation.startAt))} · ${jakartaTime(
      reservation.startAt,
      { hour: "2-digit", minute: "2-digit" },
    )} WIB`,
    `${reservation.guestCount} tamu · ${reservation.tableLayout}`,
    `Total ${formatIDR(reservation.total)}`,
    customerName ? `Reservasi atas nama ${customerName}` : "",
  ]
    .filter(Boolean)
    .join("\n");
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

  const packageLine =
    reservation.package.includedDrinks > 0
      ? `${reservation.package.includedDrinks} minuman pilihan · ${reservation.package.includedPlatters} platter`
      : "Paket F&B · Free Meeting Room By TREN 2 jam";
  const customerName = reservation.customer?.name?.trim() || "";

  const whatsappBase = site?.whatsapp || WHATSAPP_CONTACT_URL;
  const confirmHref = whatsappBase
    ? `${whatsappBase}?text=${encodeURIComponent(
        [
          `Halo Admin Tentang Kopi, saya sudah menyelesaikan pembayaran reservasi ${reservation.code} dan ingin konfirmasi reservasi.`,
          `Nama pemesan: ${customerName || "-"}`,
          `Tanggal/jadwal: ${schedule}`,
          `Total pembayaran: ${formatIDR(reservation.total)}`,
        ].join("\n"),
      )}`
    : null;

  return (
    <div className={s.done}>
      <Steps current="done" packageKind={reservation.package.minSpend > 0 ? "fnb" : "paid"} />
      <header>
        <span className={s.doneIcon} aria-hidden="true">
          <CheckIcon size={32} weight="bold" />
        </span>
        <h1 id="reservasi-step" tabIndex={-1}>
          Reservasi terkonfirmasi
        </h1>
        <span className={s.rule} aria-hidden="true" />
        <p>
          Pembayaran sudah diverifikasi server. Simpan tiket ini dan tunjukkan
          saat datang.
        </p>
      </header>

      <article className={s.ticket} ref={ticket}>
        <div className={s.ticketTop}>
          <span className={s.ticketBrand}>
            TENTANG KOPI <i>by</i> TREN
          </span>
          <span className={s.ticketStatus}>
            <CheckIcon size={13} weight="bold" aria-hidden="true" />
            Terkonfirmasi
          </span>
        </div>

        <div className={s.ticketMain}>
          <div className={s.ticketBody}>
            <div className={s.ticketHead}>
              <div>
                <p className={s.eyebrow}>KODE RESERVASI</p>
                <strong className={s.code}>{reservation.code}</strong>
              </div>
              <div className={s.ticketTotal}>
                <span>Total dibayar</span>
                <strong>{formatIDR(reservation.total)}</strong>
              </div>
            </div>
            <dl className={s.summary}>
              <div className={s.summaryName}>
                <dt>Nama</dt>
                <dd>{customerName || "-"}</dd>
              </div>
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
                <dd>{packageLine}</dd>
              </div>
              <div>
                <dt>Check-in</dt>
                <dd>Kasir Tentang Kopi, lalu naik ke lantai meeting</dd>
              </div>
              {reservation.notes && (
                <div>
                  <dt>Catatan</dt>
                  <dd>{reservation.notes}</dd>
                </div>
              )}
            </dl>
          </div>

          <div className={s.ticketStub}>
            <div className={s.ticketQr}>
              <div>
                <QrImage
                  value={reservation.code}
                  alt={`Kode check-in ${reservation.code}`}
                  size={200}
                />
              </div>
              <span>Scan untuk check-in</span>
            </div>
          </div>
        </div>

        <div className={s.ticketFoot}>
          <span>{packageLine}</span>
          <span>Status email: {reservation.notifications.emailStatus}</span>
        </div>
      </article>

      <div className={s.ticketToolbar} aria-label="Aksi tiket">
        <button
          type="button"
          className={s.primary}
          onClick={downloadCalendar}
        >
          <CalendarPlusIcon size={18} aria-hidden="true" />
          Simpan ke kalender
        </button>
        <button type="button" className={s.ghost} onClick={share}>
          <ShareNetworkIcon size={18} aria-hidden="true" />
          Bagikan ke tamu
        </button>
        <button
          type="button"
          className={s.ghost}
          onClick={downloadTicket}
          disabled={busy}
        >
          <DownloadSimpleIcon size={18} aria-hidden="true" />
          {busy ? "Menyiapkan…" : "Unduh e-ticket"}
        </button>
        {confirmHref && (
          <a
            className={`${s.ghost} ${s.confirmWa}`}
            href={confirmHref}
            target="_blank"
            rel="noopener noreferrer"
          >
            <ChatCircleIcon size={32} aria-hidden="true" />
            Konfirmasi Reservasi via WhatsApp
          </a>
        )}
      </div>

      {notice && (
        <p className={s.notice} role="status">
          {notice}
        </p>
      )}

      <div className={s.doneFoot}>
        <p className={s.small}>
          Masuk lewat kedai Tentang Kopi, lalu naik ke lantai meeting.
        </p>
        <button type="button" className={s.textButton} onClick={onRestart}>
          Buat reservasi baru
        </button>
      </div>
    </div>
  );
}
