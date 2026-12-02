"use client";

import Image from "next/image";
import {
  ClockIcon,
  UsersIcon,
  CoffeeIcon,
  ForkKnifeIcon,
} from "@phosphor-icons/react";
import type {
  AvailabilitySlot,
  PackageSnapshot,
  ReservationConfig,
} from "@/lib/api-types";
import { formatIDR } from "@/lib/reservation-client";
import {
  addDays,
  isoDate,
  jakartaDateISO,
  longDate,
  timeRange,
  type Draft,
  type PackageKind,
} from "@/lib/reservation-draft";
import { Calendar, SectionTitle, Steps } from "./parts";
import s from "./reservasi.module.css";

export function StepSchedule({
  draft,
  config,
  pkg,
  packageKind,
  slots,
  slotsLoading,
  slotsError,
  notice,
  showError,
  onChange,
  onDateChange,
  onRefresh,
  onNext,
}: {
  draft: Draft;
  config: ReservationConfig;
  pkg: PackageSnapshot;
  packageKind: PackageKind;
  slots: AvailabilitySlot[] | null;
  slotsLoading: boolean;
  slotsError: string | null;
  notice: string | null;
  showError: boolean;
  onChange: (patch: Partial<Draft>) => void;
  onDateChange: (date: string) => void;
  onRefresh: () => void;
  onNext: () => void;
}) {
  const today = jakartaDateISO(new Date().toISOString()) || isoDate(new Date());
  const min = addDays(today, config.bookingWindow.minDaysAhead);
  const max = addDays(today, config.bookingWindow.maxDaysAhead);
  const duration = pkg.durationMinutes / 60;
  const isFnb = packageKind === "fnb";
  const selectedMissing = showError && draft.start === null;

  return (
    <>
      <Steps current="schedule" packageKind={packageKind} />
      <header className={s.heading}>
        <h1 id="reservasi-step" tabIndex={-1}>
          Pilih jadwal
        </h1>
        <span className={s.rule} aria-hidden="true" />
        <p>
          Satu reservasi memakai seluruh area meeting. Slot baru terkunci saat
          Anda mulai membayar.
        </p>
      </header>

      <div className={s.split}>
        <div className={s.main}>
          <SectionTitle>Tanggal</SectionTitle>
          <Calendar
            min={min}
            max={max}
            value={draft.date}
            onChange={onDateChange}
          />

          <SectionTitle>Jam mulai</SectionTitle>
          {!draft.date ? (
            <p className={s.info}>
              Pilih tanggal dulu untuk melihat jam tersedia.
            </p>
          ) : slotsLoading ? (
            <p className={s.info} role="status">
              Memuat ketersediaan…
            </p>
          ) : slotsError ? (
            <p className={s.info} role="alert">
              {slotsError}
            </p>
          ) : !slots || slots.length === 0 ? (
            <p className={s.info} role="alert">
              Tidak ada jam tersedia pada tanggal ini.
            </p>
          ) : (
            <div className={s.slots}>
              <div>
                <h3>Jam tersedia</h3>
                <span>{longDate(draft.date)}</span>
              </div>
              <button
                type="button"
                className={s.refreshSlots}
                onClick={onRefresh}
                disabled={slotsLoading}
              >
                {slotsLoading ? "Memperbarui…" : "Perbarui jadwal"}
              </button>
              <div className={s.slotGrid}>
                {slots.map((slot) => (
                  <button
                    key={slot.startHour}
                    type="button"
                    disabled={!slot.available}
                    aria-pressed={draft.start === slot.startHour}
                    onClick={() => onChange({ start: slot.startHour })}
                  >
                    {timeRange(slot.startHour, duration)}
                    <small>{slot.available ? "Tersedia" : "Penuh"}</small>
                  </button>
                ))}
              </div>
            </div>
          )}
          {notice && (
            <p className={s.notice} role="status">
              {notice}
            </p>
          )}
          {selectedMissing && (
            <p className={s.errorText} role="alert">
              Pilih jam mulai dulu.
            </p>
          )}
          <p className={s.small}>
            Jadwal diperbarui otomatis setiap 30 detik. Slot baru dikunci saat
            pembayaran dimulai; bila sudah diambil orang lain, server akan
            menawarkan waktu lain.
          </p>

          <div className={s.rules}>
            <h3>Ketentuan ruangan</h3>
            <ul>
              <li>
                Perubahan jadwal maksimal 2 kali dan harus dikonfirmasi admin.
              </li>
              <li>
                Pembatalan paling lambat H-5 sebelum tanggal reservasi.
              </li>
              <li>
                Kerusakan barang di dalam ruang meeting wajib diganti sesuai
                nilai barang.
              </li>
              <li>
                Kelebihan waktu dikenakan Rp75.000 per jam dan dibayar di
                tempat.
              </li>
            </ul>
          </div>
        </div>

        <aside className={s.card} aria-label="Ringkasan paket">
          {isFnb ? (
            <>
              <p className={s.eyebrow}>PAKET F&amp;B</p>
              <p className={s.grandTotal}>
                <span>Meeting Room</span>
                <strong>Gratis</strong>
              </p>
              <p className={s.small}>
                Dengan belanja menu <strong>{formatIDR(pkg.minSpend)}</strong>.
              </p>
              <ul className={s.facts}>
                <li>
                  <ClockIcon size={18} aria-hidden="true" />
                  {duration} jam · selesai paling lambat jam tutup
                </li>
                <li>
                  <UsersIcon size={18} aria-hidden="true" />
                  Hingga {pkg.maxGuests} orang
                </li>
                <li>
                  <CoffeeIcon size={18} aria-hidden="true" />
                  Karaoke & Smart TV
                </li>
                <li>
                  <ForkKnifeIcon size={18} aria-hidden="true" />
                  Min. belanja {formatIDR(pkg.minSpend)}
                </li>
              </ul>
              <figure className={s.packagePhotoWide}>
                <Image
                  src="/images/meeting-room-brand-wall.jpeg"
                  alt="Ruang meeting TREN dengan karaoke dan Smart TV"
                  width={640}
                  height={360}
                  sizes="(max-width: 960px) 100vw, 320px"
                />
                <figcaption>Konfirmasi minimum Rp1.250.000 untuk ruang gratis.</figcaption>
              </figure>
            </>
          ) : (
            <>
              <p className={s.eyebrow}>PAKET MEETING</p>
              <p className={s.grandTotal}>
                <span>Area meeting</span>
                <strong>{formatIDR(pkg.price)}</strong>
              </p>
              <ul className={s.facts}>
                <li>
                  <ClockIcon size={18} aria-hidden="true" />
                  {duration} jam · selesai paling lambat jam tutup
                </li>
                <li>
                  <UsersIcon size={18} aria-hidden="true" />
                  Hingga {pkg.maxGuests} orang
                </li>
                <li>
                  <CoffeeIcon size={18} aria-hidden="true" />
                  {pkg.includedDrinks} minuman pilihan
                </li>
                <li>
                  <ForkKnifeIcon size={18} aria-hidden="true" />
                  {pkg.includedPlatters} platter
                </li>
              </ul>
              <figure className={s.packagePhoto}>
                <Image
                  src="/images/meeting-room-platter.jpeg"
                  alt="Platter camilan yang termasuk dalam paket meeting room"
                  width={640}
                  height={480}
                  sizes="(max-width: 960px) 100vw, 320px"
                />
                <figcaption>Setiap piring platter berisi 4 camilan.</figcaption>
              </figure>
            </>
          )}
          {draft.date && (
            <p className={s.info}>
              {longDate(draft.date)}
              {draft.start !== null && ` · ${timeRange(draft.start, duration)}`}
            </p>
          )}
          <button type="button" className={s.primary} onClick={onNext}>
            {isFnb ? "Lanjut ke data pemesan" : "Lanjut ke data & menu"}
          </button>
        </aside>
      </div>
    </>
  );
}
