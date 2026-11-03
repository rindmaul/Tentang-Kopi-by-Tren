"use client";

import { ClockIcon, UsersIcon, CoffeeIcon } from "@phosphor-icons/react";
import type { AvailabilitySlot, ReservationConfig } from "@/lib/api-types";
import { formatIDR } from "@/lib/reservation-client";
import {
  addDays,
  isoDate,
  jakartaDateISO,
  longDate,
  timeRange,
  type Draft,
} from "@/lib/reservation-draft";
import { Calendar, SectionTitle, Steps } from "./parts";
import s from "./reservasi.module.css";

export function StepSchedule({
  draft,
  config,
  slots,
  slotsLoading,
  slotsError,
  showError,
  onChange,
  onDateChange,
  onNext,
}: {
  draft: Draft;
  config: ReservationConfig;
  slots: AvailabilitySlot[] | null;
  slotsLoading: boolean;
  slotsError: string | null;
  showError: boolean;
  onChange: (patch: Partial<Draft>) => void;
  onDateChange: (date: string) => void;
  onNext: () => void;
}) {
  const today = jakartaDateISO(new Date().toISOString()) || isoDate(new Date());
  const min = addDays(today, config.bookingWindow.minDaysAhead);
  const max = addDays(today, config.bookingWindow.maxDaysAhead);
  const duration = config.package.durationMinutes / 60;
  const selectedMissing = showError && draft.start === null;

  return (
    <>
      <Steps current="schedule" />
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
          {selectedMissing && (
            <p className={s.errorText} role="alert">
              Pilih jam mulai dulu.
            </p>
          )}
          <p className={s.small}>
            Ketersediaan di halaman ini bersifat saran. Slot dikunci saat
            pembayaran dimulai; bila sudah diambil orang lain, server akan
            menawarkan waktu lain.
          </p>
        </div>

        <aside className={s.card} aria-label="Ringkasan paket">
          <p className={s.eyebrow}>PAKET MEETING</p>
          <p className={s.grandTotal}>
            <span>Area meeting</span>
            <strong>{formatIDR(config.package.price)}</strong>
          </p>
          <ul className={s.facts}>
            <li>
              <ClockIcon size={18} aria-hidden="true" />
              {duration} jam · selesai paling lambat jam tutup
            </li>
            <li>
              <UsersIcon size={18} aria-hidden="true" />
              Hingga {config.package.maxGuests} orang
            </li>
            <li>
              <CoffeeIcon size={18} aria-hidden="true" />
              {config.package.includedDrinks} minuman ·{" "}
              {config.package.includedPlatters} platter
            </li>
          </ul>
          {draft.date && (
            <p className={s.info}>
              {longDate(draft.date)}
              {draft.start !== null && ` · ${timeRange(draft.start, duration)}`}
            </p>
          )}
          <button type="button" className={s.primary} onClick={onNext}>
            Lanjut ke data & menu
          </button>
        </aside>
      </div>
    </>
  );
}
