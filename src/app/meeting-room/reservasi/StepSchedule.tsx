"use client";

import Image from "next/image";
import {
  BowlFoodIcon,
  ClockIcon,
  CoffeeIcon,
  ForkKnifeIcon,
  MapPinIcon,
  MicrophoneIcon,
  SquaresFourIcon,
  TelevisionIcon,
  UsersThreeIcon,
  WifiHighIcon,
} from "@phosphor-icons/react";
import { rupiah } from "@/content/site";
import { meetingPackage } from "@/content/reservation";
import {
  longDate,
  shortDate,
  startOptions,
  timeRange,
  type Booking,
  type Draft,
} from "./booking";
import { Calendar, SectionTitle } from "./parts";
import s from "./reservasi.module.css";

const included = [
  { icon: CoffeeIcon, label: `${meetingPackage.drinks} item minuman` },
  {
    icon: BowlFoodIcon,
    label: `Platter ${meetingPackage.platters} piring · 4 camilan per piring`,
  },
  { icon: ForkKnifeIcon, label: "Nasi goreng & nasi sambal hijau" },
  { icon: TelevisionIcon, label: "TV & sound system" },
  { icon: MicrophoneIcon, label: "Mic & karaoke" },
  { icon: WifiHighIcon, label: "Wi‑Fi" },
  { icon: SquaresFourIcon, label: "Susunan meja bebas" },
];

export function StepSchedule({
  draft,
  update,
  today,
  showError,
  lastBooking,
  onShowLast,
  onNext,
}: {
  draft: Draft;
  update: (patch: Partial<Draft>) => void;
  today: string;
  showError: boolean;
  lastBooking: Booking | null;
  onShowLast: () => void;
  onNext: () => void;
}) {
  const times = startOptions(draft.date);
  return (
    <>
      <header className={s.hero}>
        <p className={s.eyebrow}>RESERVASI · RUANG MEETING</p>
        <h1 id="reservasi-step" tabIndex={-1}>
          Paket Reservasi Area Lantai {meetingPackage.floor}
        </h1>
        <span className={s.rule} aria-hidden="true" />
        <ul className={s.meta}>
          <li>
            <ClockIcon size={18} aria-hidden="true" />
            {meetingPackage.hours} jam
          </li>
          <li>
            <UsersThreeIcon size={18} aria-hidden="true" />
            Maks. {meetingPackage.maxGuests} orang
          </li>
          <li>
            <MapPinIcon size={18} aria-hidden="true" />
            Lantai {meetingPackage.floor}, ruang privat
          </li>
        </ul>
      </header>

      {lastBooking && (
        <aside className={s.notice}>
          <span>
            Kamu punya reservasi <strong>{lastBooking.code}</strong> pada{" "}
            {longDate(lastBooking.date)}.
          </span>
          <button type="button" onClick={onShowLast}>
            Lihat tiket
          </button>
        </aside>
      )}

      <div className={s.split}>
        <div className={s.main}>
          <div className={s.gallery}>
            <figure>
              <Image
                src="/images/tentang-kopi-gallery/suasana-kedai.jpeg"
                alt="Area duduk Tentang Kopi dengan sofa, kursi rotan, dan meja kayu"
                className={s.galleryFirstImage}
                fill
                preload
                sizes="(max-width: 960px) 100vw, 520px"
              />
            </figure>
            <figure>
              <Image
                src="/images/meeting-room-brand-wall.jpeg"
                alt="Kursi-kursi kayu di ruang meeting"
                className={s.gallerySeatsImage}
                fill
                sizes="(max-width: 960px) 50vw, 260px"
              />
              <figcaption>Susunan meja</figcaption>
            </figure>
            <figure>
              <Image
                src="/images/meeting-room-platter.jpeg"
                alt="Platter camilan dengan kentang goreng, lumpia, dan saus"
                fill
                sizes="(max-width: 960px) 50vw, 260px"
              />
              <figcaption>Platter</figcaption>
            </figure>
          </div>

          <section className={s.block}>
            <SectionTitle>Sudah termasuk</SectionTitle>
            <ul className={s.included}>
              {included.map(({ icon: Icon, label }) => (
                <li key={label}>
                  <Icon size={22} aria-hidden="true" />
                  {label}
                </li>
              ))}
            </ul>
          </section>

          <section className={s.block}>
            <SectionTitle>Cara kerja</SectionTitle>
            <ol className={s.prose}>
              <li>Pilih tanggal dan jam mulai di samping.</li>
              <li>
                Isi data pemesan, lalu pilih {meetingPackage.drinks} minuman,
                jumlah piring platter (maks. {meetingPackage.platters}), dan
                minimal {meetingPackage.riceMin} makanan berat. Menu lain bisa
                ditambahkan dengan biaya terpisah.
              </li>
              <li>Tinjau pesanan, lalu bayar via QRIS.</li>
              <li>Tunjukkan QR atau kode reservasi ke kasir saat datang.</li>
            </ol>
          </section>

          <section className={s.block}>
            <SectionTitle>Ketentuan</SectionTitle>
            <ul className={s.prose}>
              <li>
                Reservasi dibuat paling lambat H-1, maksimal 60 hari ke depan.
              </li>
              <li>
                Durasi {meetingPackage.hours} jam untuk maksimal{" "}
                {meetingPackage.maxGuests} orang.
              </li>
              <li>Menu tambahan di luar paket dihitung sesuai harga menu.</li>
            </ul>
          </section>
        </div>

        <aside className={s.card} aria-label="Pilih jadwal">
          <div>
            <p className={s.eyebrow}>HARGA PAKET</p>
            <p className={s.price}>
              <strong>{rupiah(meetingPackage.price)}</strong>
              <span>/ {meetingPackage.hours} jam · bayar via QRIS</span>
            </p>
          </div>
          <span className={s.divider} aria-hidden="true" />

          <Calendar
            today={today}
            value={draft.date}
            onChange={(date) =>
              update({
                date,
                start:
                  draft.start !== null &&
                  startOptions(date).includes(draft.start)
                    ? draft.start
                    : null,
              })
            }
          />

          <div className={s.slots}>
            <div>
              <h3>Jam mulai</h3>
              <span>
                {draft.date ? longDate(draft.date) : "Pilih tanggal dulu"}
              </span>
            </div>
            {times.length > 0 && (
              <div className={s.slotGrid}>
                {times.map((h) => (
                  <button
                    key={h}
                    type="button"
                    aria-pressed={draft.start === h}
                    onClick={() => update({ start: h })}
                  >
                    {timeRange(h)}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className={s.cardFoot}>
            <p className={s.small}>
              Dipilih:{" "}
              <strong>
                {draft.date && draft.start !== null
                  ? `${shortDate(draft.date)} · ${timeRange(draft.start)}`
                  : "pilih tanggal dan jam mulai"}
              </strong>
            </p>
            <button type="button" className={s.primary} onClick={onNext}>
              Lanjut isi data
            </button>
            {showError && (draft.start === null || !draft.date) && (
              <p className={s.error} role="alert">
                Pilih tanggal dan jam mulai dulu.
              </p>
            )}
          </div>
        </aside>
      </div>
    </>
  );
}
