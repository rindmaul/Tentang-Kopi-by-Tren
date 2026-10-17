"use client";

import { useEffect, useState } from "react";
import { ArrowLeftIcon, QrCodeIcon, TimerIcon } from "@phosphor-icons/react";
import { DummyQris } from "@/components/DummyQris";
import { rupiah, site } from "@/content/site";
import { meetingPackage } from "@/content/reservation";
import {
  createBooking,
  formatPhone,
  listLabel,
  normalizePhone,
  pickedDrinks,
  pickedExtras,
  pickedPlatters,
  pickedRice,
  roomLabel,
  shortDate,
  timeRange,
  type Booking,
  type Draft,
  type Step,
} from "./booking";
import { PriceLines, Steps } from "./parts";
import s from "./reservasi.module.css";

const paymentWindow = () => {
  const start = Date.now();
  return [start, start + meetingPackage.paymentMinutes * 60_000];
};

function ReviewCard({
  title,
  onEdit,
  rows,
}: {
  title: string;
  onEdit: () => void;
  rows: [string, string][];
}) {
  return (
    <section className={s.reviewCard}>
      <header>
        <h2>{title}</h2>
        <button type="button" onClick={onEdit}>
          Ubah<span className={s.srOnly}> {title.toLowerCase()}</span>
        </button>
      </header>
      <dl>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function StepReview({
  draft,
  onEdit,
  onPaid,
}: {
  draft: Draft;
  onEdit: (step: Step) => void;
  onPaid: (booking: Booking) => void;
}) {
  const [agreed, setAgreed] = useState(false);
  const [payment, setPayment] = useState<Booking | null>(null);
  const [expiresAt, setExpiresAt] = useState(0);
  const [now, setNow] = useState(0);
  const [verifying, setVerifying] = useState(false);
  const extras = pickedExtras(draft.extras);

  useEffect(() => {
    if (!payment) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [payment]);

  function startPayment() {
    const [start, end] = paymentWindow();
    setPayment((current) => current ?? createBooking(draft));
    setNow(start);
    setExpiresAt(end);
  }

  function pay() {
    if (!payment) return;
    setVerifying(true);
    setTimeout(
      () => onPaid({ ...payment, paidAt: new Date().toISOString() }),
      1200,
    );
  }

  const remaining = Math.max(0, Math.ceil((expiresAt - now) / 1000));
  const expired = payment !== null && remaining === 0;
  const phone = normalizePhone(draft.phone);

  return (
    <>
      <Steps current="review" />
      <button
        type="button"
        className={s.back}
        onClick={() => onEdit("details")}
        disabled={verifying}
      >
        <ArrowLeftIcon size={18} aria-hidden="true" />
        Ubah data
      </button>

      <div className={s.split}>
        <div className={s.main}>
          <header className={s.heading}>
            <h1 id="reservasi-step" tabIndex={-1}>
              Tinjau reservasi
            </h1>
            <span className={s.rule} aria-hidden="true" />
            <p>Pastikan semua sudah benar sebelum membayar.</p>
          </header>

          <ReviewCard
            title="Detail reservasi"
            onEdit={() => onEdit("schedule")}
            rows={[
              [
                "Paket",
                `Area Lantai ${meetingPackage.floor} · ${meetingPackage.hours} jam`,
              ],
              [
                "Tanggal & jam",
                `${shortDate(draft.date)} · ${timeRange(draft.start!)}`,
              ],
              ["Jumlah tamu", `${draft.guests} orang`],
              ["Susunan meja", draft.layout],
              ["Ruang", roomLabel(draft.room)],
            ]}
          />
          <ReviewCard
            title="Pemesan"
            onEdit={() => onEdit("details")}
            rows={[
              ["Nama", draft.name.trim()],
              ["WhatsApp", phone ? formatPhone(phone) : "—"],
              ...(draft.org.trim()
                ? [["Instansi", draft.org.trim()] as [string, string]]
                : []),
              ["Keperluan", draft.purpose],
            ]}
          />
          <ReviewCard
            title="Menu"
            onEdit={() => onEdit("details")}
            rows={[
              ["Platter", listLabel(pickedPlatters(draft.platters))],
              ["Rice platter", listLabel(pickedRice(draft.rice))],
              ["Minuman", listLabel(pickedDrinks(draft.drinks))],
              ...(extras.length
                ? [["Tambahan", listLabel(extras)] as [string, string]]
                : []),
              ...(draft.notes.trim()
                ? [["Catatan", draft.notes.trim()] as [string, string]]
                : []),
            ]}
          />

          <section className={s.terms}>
            <h2>Ketentuan</h2>
            <p>
              • Datang sesuai jam yang dipilih; durasi paket{" "}
              {meetingPackage.hours} jam.
            </p>
            <p>• Tunjukkan QR atau kode reservasi ke kasir saat datang.</p>
            <p>• Menu tambahan di luar paket dihitung sesuai harga menu.</p>
          </section>
        </div>

        <aside className={s.card} aria-label="Pembayaran">
          {!payment ? (
            <>
              <p className={s.eyebrow}>RINCIAN BIAYA</p>
              <PriceLines extras={extras} />
              <p className={s.info}>
                <QrCodeIcon size={18} aria-hidden="true" />
                Bayar via QRIS setelah konfirmasi. Ini simulasi, tidak ada dana
                yang ditarik.
              </p>
              <label className={s.agree}>
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                />
                Saya setuju dengan ketentuan reservasi.
              </label>
              <button
                type="button"
                className={s.primary}
                disabled={!agreed}
                onClick={startPayment}
              >
                Konfirmasi & bayar via QRIS
              </button>
            </>
          ) : (
            <>
              <div className={s.qrHead}>
                <p className={s.eyebrow}>PEMBAYARAN QRIS</p>
                <span>SIMULASI</span>
              </div>
              <div className={s.qrBox} data-expired={expired || undefined}>
                <p className={s.merchant}>
                  {site.name.toUpperCase()}
                  <small>NMID: ID0000DUMMY0000</small>
                </p>
                <div className={s.qr}>
                  <DummyQris seed={`${payment.code}:${expiresAt}`} />
                  {expired && <p>QR kedaluwarsa</p>}
                </div>
              </div>
              <p className={s.grandTotal}>
                <span>Total bayar</span>
                <strong>{rupiah(payment.total)}</strong>
              </p>
              <p
                className={s.timer}
                role="timer"
                data-expired={expired || undefined}
              >
                <TimerIcon size={16} aria-hidden="true" />
                {expired
                  ? "Waktu pembayaran habis"
                  : `Bayar dalam ${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")}`}
              </p>
              {expired ? (
                <button
                  type="button"
                  className={s.primary}
                  onClick={startPayment}
                >
                  Buat QR baru
                </button>
              ) : (
                <button
                  type="button"
                  className={s.primary}
                  onClick={pay}
                  disabled={verifying}
                >
                  {verifying ? "Memverifikasi pembayaran…" : "Saya sudah bayar"}
                </button>
              )}
              <button
                type="button"
                className={s.ghost}
                onClick={() => setPayment(null)}
                disabled={verifying}
              >
                Batal
              </button>
              <p className={s.small}>
                Kode reservasi <strong>{payment.code}</strong>. QR ini tidak
                bisa dipindai.
              </p>
              <p className={s.srOnly} role="status">
                {verifying
                  ? "Memverifikasi pembayaran"
                  : expired
                    ? "Waktu pembayaran habis"
                    : ""}
              </p>
            </>
          )}
        </aside>
      </div>
    </>
  );
}
