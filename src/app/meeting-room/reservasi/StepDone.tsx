"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRightIcon,
  CalendarPlusIcon,
  CheckIcon,
  DownloadSimpleIcon,
  EnvelopeSimpleIcon,
  MapPinIcon,
  ShareNetworkIcon,
  WhatsappLogoIcon,
} from "@phosphor-icons/react";
import { toPng } from "html-to-image";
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
  const ticketRef = useRef<HTMLElement>(null);
  const [shared, setShared] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Auto-dismiss toast.
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2500);
    return () => window.clearTimeout(id);
  }, [toast]);

  const schedule = `${shortDate(booking.date)} · ${timeRange(
    booking.start,
  ).replace("–", "-")}`;
  const place = `Area Lantai ${meetingPackage.floor} · ${roomLabel(booking.room)}`;

  const guestMessage = `Halo ${booking.name}, terima kasih sudah reservasi!

Kode reservasi: ${booking.code}
Jadwal: ${schedule}
Tempat: ${place}

Tunjukkan pesan ini atau e-ticket yang sudah diunduh ke kasir saat datang.`;

  const adminMessage = `Halo admin ${site.name}, saya sudah reservasi ${place}.\nKode reservasi: ${booking.code}\nNama: ${booking.name}\nJadwal: ${longDate(booking.date)}, ${timeRange(booking.start)} WIB\nTotal dibayar: ${rupiah(booking.total)}`;

  const whatsappNumber = booking.phone.replace(/\D/g, "").replace(/^0/, "");
  const whatsappDigits = whatsappNumber.startsWith("62")
    ? whatsappNumber
    : `62${whatsappNumber}`;
  let contactHref = site.instagram;
  if (site.whatsapp) {
    const url = new URL(site.whatsapp);
    url.searchParams.set("text", adminMessage);
    contactHref = url.toString();
  }

  function openWhatsApp() {
    const url = `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
      guestMessage,
    )}`;
    window.open(url, "_blank", "noopener,noreferrer");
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
    const text = `Kita meeting di ${site.name}, ${place}.\n${longDate(
      booking.date,
    )}, ${timeRange(booking.start)} WIB\n${site.address}`;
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

  async function downloadTicket() {
    if (!ticketRef.current || downloading) return;
    setDownloading(true);
    try {
      const dataUrl = await toPng(ticketRef.current, {
        pixelRatio: 2,
        cacheBust: true,
        backgroundColor: "#14110d",
      });
      const link = document.createElement("a");
      link.download = `e-ticket-${booking.code}.png`;
      link.href = dataUrl;
      link.click();
      setToast("E-ticket berhasil diunduh.");
    } catch {
      setToast("Gagal mengunduh e-ticket. Coba lagi.");
    } finally {
      setDownloading(false);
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

      <article className={s.ticket} ref={ticketRef}>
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

      <div className={s.ticketActions}>
        <button
          type="button"
          className={s.primary}
          onClick={openWhatsApp}
          aria-label="Kirim e-ticket ke WhatsApp"
        >
          <WhatsappLogoIcon size={18} weight="fill" aria-hidden="true" />
          Kirim ke WhatsApp
        </button>
        <button
          type="button"
          className={s.ghost}
          onClick={downloadTicket}
          disabled={downloading}
          aria-busy={downloading}
          aria-label="Unduh e-ticket sebagai gambar PNG"
        >
          <DownloadSimpleIcon size={18} aria-hidden="true" />
          {downloading ? "Mengunduh…" : "Unduh e-ticket"}
        </button>
      </div>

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

      {toast && (
        <div className={s.toast} role="status" aria-live="polite">
          <CheckIcon size={16} weight="bold" aria-hidden="true" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
