"use client";

import { useState } from "react";
import {
  ArrowUpRightIcon,
  CalendarPlusIcon,
  CheckIcon,
  EnvelopeSimpleIcon,
  MapPinIcon,
  ShareNetworkIcon,
  WhatsappLogoIcon,
} from "@phosphor-icons/react";
import { DummyQris } from "@/components/DummyQris";
import { rupiah, site } from "@/content/site";
import { meetingPackage } from "@/content/reservation";
import {
  calendarFile,
  formatPhone,
  listLabel,
  longDate,
  roomLabel,
  shortDate,
  timeRange,
  type Booking,
} from "./booking";
import s from "./reservasi.module.css";

export type EmailStatus = "sending" | "sent" | "skipped" | "failed";

const emailNotice = (status: EmailStatus, email: string) =>
  ({
    sending: `Mengirim bukti reservasi ke ${email}…`,
    sent: `Bukti reservasi sudah dikirim ke ${email}. Cek juga folder spam.`,
    skipped: `Bukti reservasi belum bisa dikirim ke ${email}. Simpan halaman ini atau hubungi admin.`,
    failed: `Bukti reservasi gagal dikirim ke ${email}. Simpan halaman ini atau hubungi admin.`,
  })[status];

export function StepDone({
  booking,
  emailStatus,
  onRestart,
}: {
  booking: Booking;
  emailStatus: EmailStatus | null;
  onRestart: () => void;
}) {
  const [shared, setShared] = useState("");
  const schedule = `${shortDate(booking.date)} · ${timeRange(booking.start)}`;
  const place = `Area Lantai ${meetingPackage.floor} · ${roomLabel(booking.room)}`;
  const message = `Halo admin ${site.name}, saya sudah reservasi Area Lantai ${meetingPackage.floor}.\nKode reservasi: ${booking.code}\nNama: ${booking.name}\nJadwal: ${longDate(booking.date)}, ${timeRange(booking.start)} WIB\nTotal dibayar: ${rupiah(booking.total)}`;
  let contactHref = site.instagram;
  if (site.whatsapp) {
    const url = new URL(site.whatsapp);
    url.searchParams.set("text", message);
    contactHref = url.toString();
  }

  function saveCalendar() {
    const blob = new Blob([calendarFile(booking, site.address)], {
      type: "text/calendar",
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `reservasi-${booking.code}.ics`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  async function share() {
    const text = `Kita meeting di ${site.name}, ${place}.\n${longDate(booking.date)}, ${timeRange(booking.start)} WIB\n${site.address}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Undangan meeting", text });
        return;
      }
      await navigator.clipboard.writeText(text);
      setShared("Detail acara disalin. Tempel ke chat tamu.");
    } catch (err) {
      if ((err as Error).name !== "AbortError")
        setShared("Gagal membagikan. Coba salin manual dari tiket ini.");
    }
  }

  return (
    <div className={s.done}>
      <header>
        <span className={s.doneIcon} aria-hidden="true">
          <CheckIcon size={32} weight="bold" />
        </span>
        <h1 id="reservasi-step" tabIndex={-1}>
          Reservasi terkonfirmasi
        </h1>
        <span className={s.rule} aria-hidden="true" />
        <p>
          Terima kasih, {booking.name}. Tunjukkan QR atau kode reservasi ini ke
          kasir saat datang.
        </p>
      </header>

      <article className={s.ticket}>
        <div className={s.ticketQr}>
          <div>
            <DummyQris seed={booking.code} />
          </div>
          <span>Tunjukkan ke kasir saat datang</span>
        </div>
        <div className={s.ticketBody}>
          <div>
            <p className={s.eyebrow}>KODE RESERVASI</p>
            <strong className={s.code}>{booking.code}</strong>
          </div>
          <span className={s.divider} aria-hidden="true" />
          <dl className={s.summary}>
            <div>
              <dt>Jadwal</dt>
              <dd>{schedule}</dd>
            </div>
            <div>
              <dt>Tempat</dt>
              <dd>{place}</dd>
            </div>
            <div>
              <dt>Tamu</dt>
              <dd>
                {booking.guests} orang · {booking.layout}
              </dd>
            </div>
            <div>
              <dt>Menu</dt>
              <dd>
                {listLabel([
                  ...booking.platters,
                  ...booking.drinks,
                  ...booking.extras,
                ])}
              </dd>
            </div>
            <div>
              <dt>Dibayar via QRIS</dt>
              <dd className={s.gold}>{rupiah(booking.total)}</dd>
            </div>
          </dl>
        </div>
      </article>

      {emailStatus && booking.email && (
        <p className={s.info} role="status">
          <EnvelopeSimpleIcon size={20} aria-hidden="true" />
          <span>{emailNotice(emailStatus, booking.email)}</span>
        </p>
      )}

      <p className={s.info}>
        <WhatsappLogoIcon size={20} aria-hidden="true" />
        <span>
          Ada pertanyaan atau perubahan jadwal? Hubungi admin di{" "}
          {site.whatsappNumber ? (
            <a href={contactHref}>
              WhatsApp {formatPhone(site.whatsappNumber.replace(/^62/, ""))}
            </a>
          ) : (
            <a href={site.instagram}>Instagram @tentangkopibytren</a>
          )}{" "}
          dengan menyebut kode <strong>{booking.code}</strong>.
        </span>
      </p>

      <p className={s.info}>
        <MapPinIcon size={20} aria-hidden="true" />
        <span>
          {site.address} Masuk lewat kedai Tentang Kopi, lalu naik ke lantai{" "}
          {meetingPackage.floor}.
          {site.maps && (
            <>
              {" "}
              <a href={site.maps}>Buka di Google Maps</a>
            </>
          )}
        </span>
      </p>

      <div className={s.doneActions}>
        <button type="button" className={s.ghost} onClick={saveCalendar}>
          <CalendarPlusIcon size={18} aria-hidden="true" />
          Simpan ke kalender
        </button>
        <button type="button" className={s.ghost} onClick={share}>
          <ShareNetworkIcon size={18} aria-hidden="true" />
          Bagikan ke tamu
        </button>
        <a className={s.primary} href={contactHref}>
          Hubungi admin via {site.whatsapp ? "WhatsApp" : "Instagram"}
          <ArrowUpRightIcon size={16} aria-hidden="true" />
        </a>
      </div>
      <p className={s.small} role="status">
        {shared}
      </p>
      <button type="button" className={s.textLink} onClick={onRestart}>
        Buat reservasi baru
      </button>
    </div>
  );
}
