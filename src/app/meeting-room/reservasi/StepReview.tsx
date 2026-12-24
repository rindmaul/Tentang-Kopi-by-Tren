"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  QrCodeIcon,
  TimerIcon,
} from "@phosphor-icons/react";
import type {
  PackageSnapshot,
  QuoteResponse,
  Reservation,
  ReservationConfig,
} from "@/lib/api-types";
import { ApiError } from "@/lib/api";
import {
  buildQuoteInput,
  createQuote,
  createReservation,
  formatIDR,
  getReservation,
  paymentCopy,
  paymentPhase,
  requestPaymentRefresh,
  withSession,
  type PaymentPhase,
} from "@/lib/reservation-client";
import {
  idempotencyKeyFor,
  jakartaDateISO,
  jakartaTime,
  listLabel,
  normalizePhone,
  formatPhone,
  saveReservationID,
  shortDate,
  timeRange,
  type Draft,
  type PackageKind,
  type Picked,
  type Step,
} from "@/lib/reservation-draft";
import { PriceLines, Steps } from "./parts";
import s from "./reservasi.module.css";

const TERMINAL: PaymentPhase[] = ["paid", "failed", "expired", "review"];

function messageOf(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === "slot_unavailable")
      return "Slot ini baru saja diambil orang lain. Silakan kembali dan pilih jam lain.";
    if (error.code === "quote_changed")
      return "Harga paket berubah. Silakan tinjau ulang sebelum membayar.";
    return error.message;
  }
  return "Terjadi kesalahan. Coba lagi.";
}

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

function pickedLines(quote: QuoteResponse, kind: "drink" | "extra"): Picked[] {
  return quote.items
    .filter((item) => item.selection === kind && item.quantity > 0)
    .map((item) => ({ name: item.name, qty: item.quantity }));
}

function pickedFromReservation(
  reservation: Reservation,
  kind: "drink" | "extra",
): Picked[] {
  return reservation.items
    .filter((item) => item.selection === kind && item.quantity > 0)
    .map((item) => ({ name: item.name, qty: item.quantity }));
}

export function StepReview({
  draft,
  config,
  pkg,
  packageKind,
  initialReservation,
  onEdit,
  onConfirmed,
  onRestart,
}: {
  draft: Draft;
  config: ReservationConfig;
  pkg: PackageSnapshot;
  packageKind: PackageKind;
  initialReservation?: Reservation | null;
  onEdit: (step: Step) => void;
  onConfirmed: (reservation: Reservation) => void;
  onRestart: () => void;
}) {
  const [quote, setQuote] = useState<QuoteResponse | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [reservation, setReservation] = useState<Reservation | null>(
    initialReservation ?? null,
  );
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pollError, setPollError] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [remaining, setRemaining] = useState(0);
  const [clockReady, setClockReady] = useState(false);
  const notified = useRef(false);

  const phase: PaymentPhase | null = reservation
    ? paymentPhase(reservation)
    : null;

  const isFnb = reservation
    ? reservation.package.minSpend > 0
    : packageKind === "fnb";
  const duration =
    (reservation?.package.durationMinutes ?? pkg.durationMinutes) / 60;

  // Quote awal untuk ditinjau. Klik bayar tetap meminta quote baru.
  useEffect(() => {
    if (reservation) return;
    let cancelled = false;
    withSession((csrf) =>
      createQuote(buildQuoteInput(draft, config, pkg.id), csrf),
    )
      .then((fresh) => {
        if (!cancelled) setQuote(fresh);
      })
      .catch((err) => {
        if (!cancelled) setQuoteError(messageOf(err));
      });
    return () => {
      cancelled = true;
    };
  }, [draft, config, reservation, pkg.id]);

  // Polling status: berhenti di status terminal, jeda saat tab tersembunyi,
  // dan backoff saat error.
  const reservationID = reservation?.id;
  useEffect(() => {
    if (!reservationID) return;
    let cancelled = false;
    let delay = 2000;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const schedule = (ms: number) => {
      timer = setTimeout(tick, ms);
    };
    const tick = async () => {
      if (cancelled) return;
      if (document.visibilityState === "hidden") {
        schedule(4000);
        return;
      }
      try {
        const fresh = await getReservation(reservationID);
        if (cancelled) return;
        setReservation(fresh);
        setPollError(false);
        delay = 2000;
        if (TERMINAL.includes(paymentPhase(fresh))) return;
      } catch {
        if (cancelled) return;
        setPollError(true);
        delay = Math.min(delay * 2, 8000);
      }
      schedule(delay);
    };

    // Kalau status awal sudah terminal, tidak perlu polling.
    if (reservation && TERMINAL.includes(paymentPhase(reservation))) return;

    schedule(delay);
    const wake = () => {
      if (document.visibilityState === "visible") {
        if (timer) clearTimeout(timer);
        tick();
      }
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("focus", wake);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("focus", wake);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reservationID, phase]);

  // Sisa waktu dihitung dari serverTime dan expiresAt, bukan jam browser.
  // Hitung ulang setiap ada data baru, lalu hitung mundur di antara polling.
  useEffect(() => {
    if (!reservation) return;
    const id = setTimeout(() => {
      const seconds = Math.max(
        0,
        Math.ceil(
          (Date.parse(reservation.payment.expiresAt) -
            Date.parse(reservation.serverTime)) /
            1000,
        ),
      );
      setRemaining(seconds);
      setClockReady(true);
    }, 0);
    return () => clearTimeout(id);
  }, [reservation]);

  useEffect(() => {
    if (!reservation || phase !== "pending") return;
    const id = setInterval(
      () => setRemaining((seconds) => Math.max(0, seconds - 1)),
      1000,
    );
    return () => clearInterval(id);
  }, [reservation, phase]);

  useEffect(() => {
    if (reservation && phase === "paid" && !notified.current) {
      notified.current = true;
      onConfirmed(reservation);
    }
  }, [reservation, phase, onConfirmed]);

  const expired =
    phase === "pending" &&
    clockReady &&
    remaining === 0 &&
    reservation !== null;
  const checkoutUrl = reservation?.payment.checkoutUrl;
  const openCheckout = !expired && checkoutUrl ? checkoutUrl : null;

  async function startPayment() {
    setBusy(true);
    setError(null);
    try {
      const csrf = await withSession((token) => Promise.resolve(token));
      // Quote baru tepat sebelum membuat reservasi; total bisa berubah.
      const fresh = await createQuote(
        buildQuoteInput(draft, config, pkg.id),
        csrf,
      );
      if (
        quote &&
        (fresh.total !== quote.total ||
          fresh.configurationRevision !== quote.configurationRevision)
      ) {
        setQuote(fresh);
        setError(
          "Harga atau ketersediaan berubah. Tinjau ulang total sebelum membayar.",
        );
        return;
      }
      setQuote(fresh);
      const created = await createReservation(
        fresh.quoteId,
        csrf,
        idempotencyKeyFor(fresh.quoteId),
      );
      saveReservationID(created.id);
      setReservation(created);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function checkStatus() {
    if (!reservation) return;
    setChecking(true);
    setError(null);
    try {
      await withSession((csrf) => requestPaymentRefresh(reservation.id, csrf));
      const fresh = await getReservation(reservation.id);
      setReservation(fresh);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setChecking(false);
    }
  }

  const phone = normalizePhone(reservation?.customer?.phone ?? draft.phone);
  const copy = phase ? paymentCopy(phase) : null;

  // Saat reservasi sudah ada (dibuat atau dipulihkan setelah kembali dari
  // DOKU), data server menjadi sumber tampilan. Draft lokal bisa saja sudah
  // kosong setelah halaman dimuat ulang.
  const scheduleLabel = reservation
    ? `${shortDate(jakartaDateISO(reservation.startAt))} · ${jakartaTime(
        reservation.startAt,
        { hour: "2-digit", minute: "2-digit" },
      )}–${jakartaTime(reservation.endAt, { hour: "2-digit", minute: "2-digit" })}`
    : draft.date
      ? `${shortDate(draft.date)} · ${timeRange(draft.start ?? 8, duration)}`
      : "—";
  const guestCount = reservation?.guestCount ?? draft.guests;
  const tableLayout = reservation?.tableLayout || draft.layout || "—";
  const customerName = (reservation?.customer?.name ?? draft.name).trim();
  const customerEmail = (reservation?.customer?.email ?? draft.email).trim();
  const customerOrg = (reservation?.customer?.organization ?? draft.org).trim();
  const customerPurpose = reservation?.purpose ?? draft.purpose;
  const customerNotes = (reservation?.notes ?? draft.notes).trim();
  const platterCount = reservation
    ? reservation.items
        .filter((item) => item.selection === "platter")
        .reduce((sum, item) => sum + item.quantity, 0)
    : draft.platters;
  const drinkLines = reservation
    ? pickedFromReservation(reservation, "drink")
    : quote
      ? pickedLines(quote, "drink")
      : [];
  const extraLines = reservation
    ? pickedFromReservation(reservation, "extra")
    : quote
      ? pickedLines(quote, "extra")
      : [];

  return (
    <>
      <Steps current="review" packageKind={isFnb ? "fnb" : "paid"} />
      <button
        type="button"
        className={s.back}
        onClick={() => onEdit(isFnb ? "menu" : "details")}
        disabled={busy || !!reservation}
      >
        <ArrowLeftIcon size={18} aria-hidden="true" />
        {isFnb ? "Ubah menu" : "Ubah data"}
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
                isFnb
                  ? `F&B · Free Meeting Room By TREN ${duration} jam`
                  : `Area meeting · ${duration} jam`,
              ],
              ["Tanggal & jam", scheduleLabel],
              ["Jumlah tamu", `${guestCount} orang`],
              ["Susunan meja", tableLayout],
            ]}
          />
          <ReviewCard
            title="Pemesan"
            onEdit={() => onEdit("details")}
            rows={[
              ["Nama", customerName || "—"],
              ["WhatsApp", phone ? formatPhone(phone) : "—"],
              ["Email", customerEmail || "—"],
              ...(customerOrg
                ? [["Instansi", customerOrg] as [string, string]]
                : []),
              ["Keperluan", customerPurpose || "—"],
            ]}
          />
          <ReviewCard
            title="Menu"
            onEdit={() => onEdit(isFnb ? "menu" : "details")}
            rows={
              isFnb
                ? ([["Menu", listLabel(extraLines)]] as [string, string][])
                : [
                    [
                      "Platter",
                      platterCount > 0 ? `${platterCount} piring` : "—",
                    ],
                    ["Minuman", listLabel(drinkLines)],
                    ...(extraLines.length
                      ? [
                          ["Tambahan", listLabel(extraLines)] as [
                            string,
                            string,
                          ],
                        ]
                      : []),
                    ...(customerNotes
                      ? [["Catatan", customerNotes] as [string, string]]
                      : []),
                  ]
            }
          />
        </div>

        <aside className={s.card} aria-label="Pembayaran">
          {!reservation ? (
            <>
              <p className={s.eyebrow}>RINCIAN BIAYA</p>
              {quote ? (
                <PriceLines
                  packageLabel={
                    isFnb
                      ? `Meeting Room · ${duration} jam`
                      : `Paket area meeting · ${duration} jam`
                  }
                  packagePrice={pkg.price}
                  packagePriceLabel={isFnb ? "Gratis" : formatIDR(pkg.price)}
                  includedLabel={
                    isFnb
                      ? "Min. belanja"
                      : `${pkg.includedDrinks} minuman · ${pkg.includedPlatters} platter`
                  }
                  includedValue={isFnb ? formatIDR(pkg.minSpend) : "Termasuk"}
                  items={quote.items}
                  total={quote.total}
                  totalLabel={isFnb ? "Total menu" : "Total"}
                />
              ) : quoteError ? (
                <p className={s.errorText} role="alert">
                  {quoteError}
                </p>
              ) : (
                <p className={s.info} role="status">
                  Menghitung total…
                </p>
              )}
              <p className={s.info}>
                <QrCodeIcon size={18} aria-hidden="true" />
                Bayar QRIS di halaman DOKU. Slot dikunci saat pembayaran
                dimulai.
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
                disabled={!agreed || !quote || busy}
                onClick={startPayment}
              >
                {busy
                  ? "Menyiapkan pembayaran…"
                  : isFnb
                    ? "Konfirmasi & bayar menu via QRIS"
                    : "Konfirmasi & bayar via QRIS"}
              </button>
              {error && (
                <p className={s.errorText} role="alert">
                  {error}
                </p>
              )}
            </>
          ) : (
            <>
              <p className={s.eyebrow}>PEMBAYARAN QRIS</p>
              {copy && phase !== "pending" && phase !== "paid" ? (
                <>
                  <p className={s.info}>
                    <strong>{copy.title}</strong>
                  </p>
                  <p className={s.small}>{copy.message}</p>
                  {pollError && (
                    <p className={s.small}>Koneksi bermasalah, mencoba lagi…</p>
                  )}
                  {(phase === "unknown" || phase === "review") && (
                    <button
                      type="button"
                      className={s.primary}
                      onClick={checkStatus}
                      disabled={checking}
                    >
                      {checking ? "Memeriksa…" : "Periksa status pembayaran"}
                    </button>
                  )}
                  {(phase === "failed" || phase === "expired") && (
                    <button
                      type="button"
                      className={s.primary}
                      onClick={onRestart}
                    >
                      Buat reservasi baru
                    </button>
                  )}
                </>
              ) : phase === "paid" ? (
                <p className={s.info}>
                  <CheckCircleIcon size={18} aria-hidden="true" /> Pembayaran
                  diterima.
                </p>
              ) : (
                <>
                  <div className={s.payHead}>
                    <span>QRIS</span>
                    <span>{reservation.code}</span>
                  </div>
                  <p className={s.grandTotal}>
                    <span>Total bayar</span>
                    <strong>{formatIDR(reservation.total)}</strong>
                  </p>
                  <p
                    className={s.timer}
                    role="timer"
                    data-expired={expired || undefined}
                  >
                    <TimerIcon size={16} aria-hidden="true" />
                    {expired
                      ? "Waktu pembayaran habis, memeriksa status akhir…"
                      : `Bayar dalam ${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")}`}
                  </p>
                  {openCheckout ? (
                    <>
                      <a
                        className={s.primary}
                        href={openCheckout}
                        aria-describedby="checkout-doku-note"
                      >
                        <ArrowRightIcon size={18} aria-hidden="true" />
                        Buka halaman pembayaran QRIS
                      </a>
                      <p id="checkout-doku-note" className={s.small}>
                        Halaman pembayaran QRIS DOKU terbuka di tab ini. Setelah
                        membayar, Anda akan kembali ke halaman reservasi ini.
                      </p>
                    </>
                  ) : (
                    <p className={s.info} role="status">
                      <QrCodeIcon size={18} aria-hidden="true" />
                      {expired
                        ? "Batas waktu pembayaran tercapai. Kami sedang memeriksa status akhir pembayaran."
                        : "Halaman pembayaran QRIS sedang disiapkan. Anda dapat memeriksa status pembayaran di bawah ini."}
                    </p>
                  )}
                  <button
                    type="button"
                    className={openCheckout ? s.ghost : s.primary}
                    onClick={checkStatus}
                    disabled={checking}
                  >
                    {checking ? "Memeriksa…" : "Periksa status pembayaran"}
                  </button>
                  <p className={s.small}>
                    Status diperbarui otomatis. Jangan menutup halaman sebelum
                    pembayaran terkonfirmasi.
                  </p>
                </>
              )}
              {error && (
                <p className={s.errorText} role="alert">
                  {error}
                </p>
              )}
            </>
          )}
        </aside>
      </div>
    </>
  );
}
