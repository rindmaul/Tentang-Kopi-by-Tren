"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  ArrowLeftIcon,
  ArrowUpRightIcon,
  CheckCircleIcon,
  MinusIcon,
  PlusIcon,
  TimerIcon,
} from "@phosphor-icons/react";
import { DummyQris } from "@/components/DummyQris";
import { rupiah, site, type MenuItem } from "@/content/site";
import {
  drinkGroups,
  meetingPackage,
  openingHours,
  platterOptions,
  purposes,
  rooms,
  type RoomId,
} from "@/content/reservation";
import s from "./reservasi.module.css";

type Step = "form" | "payment" | "success";
type Picked = { name: string; qty: number };
type Booking = {
  code: string;
  name: string;
  phone: string;
  email: string;
  date: string;
  start: number;
  room: RoomId;
  guests: number;
  purpose: string;
  notes: string;
  platters: Picked[];
  drinks: Picked[];
  total: number;
  paidAt?: string;
};
type FormState = {
  name: string;
  phone: string;
  email: string;
  date: string;
  start: string;
  room: RoomId;
  guests: string;
  purpose: string;
  notes: string;
};
type Field = keyof FormState | "platters" | "drinks";
type Counts = Record<string, number>;

const emptyForm: FormState = {
  name: "",
  phone: "",
  email: "",
  date: "",
  start: "",
  room: "indoor",
  guests: "",
  purpose: "",
  notes: "",
};
const fieldOrder: Field[] = [
  "name",
  "phone",
  "email",
  "date",
  "start",
  "guests",
  "purpose",
  "platters",
  "drinks",
];
const steps: [Step, string][] = [
  ["form", "Isi data"],
  ["payment", "Pembayaran"],
  ["success", "Selesai"],
];

// Nama minuman yang sama di dua kategori (mis. Americano) diberi label kategori.
const drinkItems = drinkGroups.flatMap((group) =>
  group.items.map((item) => ({
    ...item,
    label:
      drinkGroups.filter((g) => g.items.some((i) => i.name === item.name))
        .length > 1
        ? `${item.name} (${group.label})`
        : item.name,
  })),
);

const pad = (n: number) => String(n).padStart(2, "0");
const isoDate = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const addDays = (iso: string, days: number) => {
  const d = parseDate(iso);
  d.setDate(d.getDate() + days);
  return isoDate(d);
};
const longDate = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(parseDate(iso));
const hourLabel = (h: number) => `${pad(h)}.00`;
const timeRange = (start: number) =>
  `${hourLabel(start)}–${hourLabel(start + meetingPackage.hours)} WIB`;
const startOptions = (date: string) => {
  if (!date) return [];
  const [open, close] = openingHours[parseDate(date).getDay()];
  return Array.from(
    { length: close - meetingPackage.hours - open + 1 },
    (_, i) => open + i,
  );
};
const total = (counts: Counts) =>
  Object.values(counts).reduce((sum, n) => sum + n, 0);
const picked = (items: (MenuItem & { label?: string })[], counts: Counts) =>
  items
    .filter((item) => counts[item.id])
    .map((item) => ({ name: item.label ?? item.name, qty: counts[item.id] }));
const bookingCode = () => {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(5));
  return `TK3-${Array.from(bytes, (n) => alphabet[n % alphabet.length]).join("")}`;
};
const roomLabel = (id: RoomId) => rooms.find((r) => r.id === id)!.label;

// Reservasi terakhir disimpan di browser karena situs ini belum punya backend.
const STORAGE_KEY = "tentang-kopi:reservasi-terakhir";
const STORAGE_EVENT = "tentang-kopi:reservasi";
const subscribeStorage = (onChange: () => void) => {
  window.addEventListener("storage", onChange);
  window.addEventListener(STORAGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(STORAGE_EVENT, onChange);
  };
};
const readStorage = () => {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
};
const saveBooking = (booking: Booking) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(booking));
    window.dispatchEvent(new Event(STORAGE_EVENT));
  } catch {}
};
const noopSubscribe = () => () => {};

function validate(
  form: FormState,
  platters: Counts,
  drinks: Counts,
  today: string,
) {
  const errors: Partial<Record<Field, string>> = {};
  const guests = Number(form.guests);
  if (form.name.trim().length < 3) errors.name = "Isi nama lengkap.";
  if (!/^(\+62|62|0)8\d{7,12}$/.test(form.phone.replace(/[\s-]/g, "")))
    errors.phone = "Isi nomor WhatsApp yang valid, misalnya 0812 3456 7890.";
  if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email))
    errors.email = "Format email belum benar.";
  if (!form.date) errors.date = "Pilih tanggal acara.";
  else if (form.date < addDays(today, 1) || form.date > addDays(today, 60))
    errors.date = "Reservasi bisa dibuat untuk H-1 sampai 60 hari ke depan.";
  if (!startOptions(form.date).includes(Number(form.start)) || !form.start)
    errors.start = "Pilih jam mulai.";
  if (
    !Number.isInteger(guests) ||
    guests < 1 ||
    guests > meetingPackage.maxGuests
  )
    errors.guests = `Jumlah tamu 1–${meetingPackage.maxGuests} orang.`;
  if (!form.purpose) errors.purpose = "Pilih keperluan acara.";
  if (total(platters) !== meetingPackage.platters)
    errors.platters = `Pilih tepat ${meetingPackage.platters} platter.`;
  if (total(drinks) !== meetingPackage.drinks)
    errors.drinks = `Pilih tepat ${meetingPackage.drinks} minuman.`;
  return errors;
}

function Picker({
  items,
  counts,
  limit,
  onChange,
}: {
  items: MenuItem[];
  counts: Counts;
  limit: number;
  onChange: (id: string, qty: number) => void;
}) {
  const full = total(counts) >= limit;
  return (
    <ul className={s.picker}>
      {items.map((item) => {
        const qty = counts[item.id] ?? 0;
        return (
          <li key={item.id} data-active={qty > 0 || undefined}>
            <span>{item.name}</span>
            <div className={s.stepper}>
              <button
                type="button"
                aria-label={`Kurangi ${item.name}`}
                disabled={qty === 0}
                onClick={() => onChange(item.id, qty - 1)}
              >
                <MinusIcon size={14} aria-hidden="true" />
              </button>
              <output aria-label={`Jumlah ${item.name}`}>{qty}</output>
              <button
                type="button"
                aria-label={`Tambah ${item.name}`}
                disabled={full}
                onClick={() => onChange(item.id, qty + 1)}
              >
                <PlusIcon size={14} aria-hidden="true" />
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function SummaryRows({ booking }: { booking: Booking }) {
  return (
    <dl className={s.rows}>
      <div>
        <dt>Tanggal</dt>
        <dd>{longDate(booking.date)}</dd>
      </div>
      <div>
        <dt>Jam</dt>
        <dd>{timeRange(booking.start)}</dd>
      </div>
      <div>
        <dt>Ruang</dt>
        <dd>
          {roomLabel(booking.room)}, lantai {meetingPackage.floor}
        </dd>
      </div>
      <div>
        <dt>Tamu</dt>
        <dd>{booking.guests} orang</dd>
      </div>
      <div>
        <dt>Platter</dt>
        <dd>{booking.platters.map((p) => `${p.qty}× ${p.name}`).join(", ")}</dd>
      </div>
      <div>
        <dt>Minuman</dt>
        <dd>{booking.drinks.map((d) => `${d.qty}× ${d.name}`).join(", ")}</dd>
      </div>
    </dl>
  );
}

export function ReservationFlow() {
  const [step, setStep] = useState<Step>("form");
  const [form, setForm] = useState(emptyForm);
  const [platters, setPlatters] = useState<Counts>({});
  const [drinks, setDrinks] = useState<Counts>({});
  const [drinkTab, setDrinkTab] = useState(drinkGroups[0].id);
  const [showErrors, setShowErrors] = useState(false);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [expiresAt, setExpiresAt] = useState(0);
  const [now, setNow] = useState(0);
  const [verifying, setVerifying] = useState(false);

  // Tanggal hari ini dibaca di browser; halaman ini di-prerender saat build.
  const today = useSyncExternalStore(
    noopSubscribe,
    () => isoDate(new Date()),
    () => "",
  );
  const storedRaw = useSyncExternalStore(
    subscribeStorage,
    readStorage,
    () => null,
  );
  const lastBooking = useMemo(() => {
    try {
      return storedRaw ? (JSON.parse(storedRaw) as Booking) : null;
    } catch {
      return null;
    }
  }, [storedRaw]);

  // Pindah langkah: kembali ke atas dan fokuskan judul langkah untuk pembaca layar.
  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    window.scrollTo({ top: 0 });
    document.getElementById("reservasi-step")?.focus({ preventScroll: true });
  }, [step]);

  useEffect(() => {
    if (step !== "payment") return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [step]);

  const errors = showErrors
    ? validate(form, platters, drinks, today)
    : ({} as ReturnType<typeof validate>);
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));
  const field = (key: Field) => ({
    id: `res-${key}`,
    "aria-invalid": errors[key] ? true : undefined,
    "aria-describedby": errors[key] ? `res-${key}-error` : undefined,
  });
  const error = (key: Field) =>
    errors[key] && (
      <p id={`res-${key}-error`} className={s.error}>
        {errors[key]}
      </p>
    );
  const times = startOptions(form.date);
  const platterCount = total(platters);
  const drinkCount = total(drinks);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const found = validate(form, platters, drinks, today);
    const first = fieldOrder.find((key) => found[key]);
    if (first) {
      setShowErrors(true);
      document.getElementById(`res-${first}`)?.focus();
      return;
    }
    setBooking({
      code: bookingCode(),
      name: form.name.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      date: form.date,
      start: Number(form.start),
      room: form.room,
      guests: Number(form.guests),
      purpose: form.purpose,
      notes: form.notes.trim(),
      platters: picked(platterOptions, platters),
      drinks: picked(drinkItems, drinks),
      total: meetingPackage.price,
    });
    renewPayment();
    setStep("payment");
  }

  function renewPayment() {
    const t = Date.now();
    setNow(t);
    setExpiresAt(t + meetingPackage.paymentMinutes * 60_000);
  }

  function pay() {
    if (!booking) return;
    setVerifying(true);
    setTimeout(() => {
      const paid = { ...booking, paidAt: new Date().toISOString() };
      saveBooking(paid);
      setBooking(paid);
      setVerifying(false);
      setStep("success");
    }, 1200);
  }

  function startOver() {
    setForm(emptyForm);
    setPlatters({});
    setDrinks({});
    setShowErrors(false);
    setBooking(null);
    setStep("form");
  }

  const stepIndex = steps.findIndex(([id]) => id === step);
  const stepper = (
    <ol className={s.steps} aria-label="Tahapan reservasi">
      {steps.map(([id, label], i) => (
        <li
          key={id}
          data-state={
            i < stepIndex ? "done" : i === stepIndex ? "current" : undefined
          }
          aria-current={i === stepIndex ? "step" : undefined}
        >
          <span>{i + 1}</span>
          {label}
        </li>
      ))}
    </ol>
  );

  if (step === "payment" && booking) {
    const remaining = Math.max(0, Math.ceil((expiresAt - now) / 1000));
    const expired = remaining === 0;
    return (
      <>
        {stepper}
        <section className={s.payment} aria-labelledby="reservasi-step">
          <div className={s.qrCard} data-expired={expired || undefined}>
            <header>
              <strong>QRIS</strong>
              <span>SIMULASI</span>
            </header>
            <p className={s.merchant}>
              {site.name.toUpperCase()}
              <small>NMID: ID0000DUMMY0000</small>
            </p>
            <div className={s.qr}>
              <DummyQris seed={`${booking.code}:${expiresAt}`} />
              {expired && <p>QR kedaluwarsa</p>}
            </div>
            <p className={s.qrAmount}>{rupiah(booking.total)}</p>
            <p className={s.timer} role="timer">
              <TimerIcon size={16} aria-hidden="true" />
              {expired
                ? "Waktu pembayaran habis"
                : `Bayar dalam ${Math.floor(remaining / 60)}:${pad(remaining % 60)}`}
            </p>
          </div>

          <div className={s.paymentInfo}>
            <p className={s.eyebrow}>KODE BOOKING {booking.code}</p>
            <h2 id="reservasi-step" tabIndex={-1}>
              Selesaikan pembayaran.
            </h2>
            <p className={s.notice}>
              Ini pembayaran dummy untuk demo. QR tidak bisa dipindai dan tidak
              ada dana yang ditarik.
            </p>
            <ol className={s.howTo}>
              <li>Buka aplikasi e-wallet atau mobile banking.</li>
              <li>Pindai kode QRIS di samping.</li>
              <li>
                Pastikan nominal {rupiah(booking.total)} lalu konfirmasi
                pembayaran.
              </li>
            </ol>
            <SummaryRows booking={booking} />
            <div className={s.actions}>
              {expired ? (
                <button
                  type="button"
                  className={s.primary}
                  onClick={renewPayment}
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
                className={s.secondary}
                onClick={() => setStep("form")}
                disabled={verifying}
              >
                <ArrowLeftIcon size={16} aria-hidden="true" />
                Ubah data
              </button>
            </div>
            <p className={s.srOnly} role="status">
              {verifying
                ? "Memverifikasi pembayaran"
                : expired
                  ? "Waktu pembayaran habis"
                  : ""}
            </p>
          </div>
        </section>
      </>
    );
  }

  if (step === "success" && booking) {
    const message = `Halo admin ${site.name}, saya sudah reservasi Meeting Room lantai ${meetingPackage.floor}.\nKode booking: ${booking.code}\nNama: ${booking.name}\nTanggal: ${longDate(booking.date)}, ${timeRange(booking.start)}`;
    let contactHref = site.instagram;
    if (site.whatsapp) {
      const url = new URL(site.whatsapp);
      url.searchParams.set("text", message);
      contactHref = url.toString();
    }
    return (
      <>
        {stepper}
        <section className={s.success} aria-labelledby="reservasi-step">
          <CheckCircleIcon size={52} weight="light" aria-hidden="true" />
          <h2 id="reservasi-step" tabIndex={-1}>
            Reservasi terkonfirmasi.
          </h2>
          <p>
            Terima kasih, {booking.name}. Tunjukkan kode booking ini ke kasir
            saat datang.
          </p>
          <article className={s.ticket}>
            <header>
              <span>Kode booking</span>
              <strong>{booking.code}</strong>
            </header>
            <SummaryRows booking={booking} />
            {booking.notes && (
              <p className={s.ticketNote}>Catatan: {booking.notes}</p>
            )}
            <footer>
              <span>Dibayar via QRIS</span>
              <strong>{rupiah(booking.total)}</strong>
            </footer>
          </article>
          <div className={s.actions}>
            <a className={s.primary} href={contactHref}>
              Konfirmasi ke admin via {site.whatsapp ? "WhatsApp" : "Instagram"}
              <ArrowUpRightIcon size={16} aria-hidden="true" />
            </a>
            <button type="button" className={s.secondary} onClick={startOver}>
              Buat reservasi baru
            </button>
          </div>
        </section>
      </>
    );
  }

  return (
    <>
      {stepper}
      {lastBooking?.paidAt && today && lastBooking.date >= today && (
        <aside className={s.lastBooking}>
          <span>
            Kamu punya reservasi <strong>{lastBooking.code}</strong> pada{" "}
            {longDate(lastBooking.date)}.
          </span>
          <button
            type="button"
            onClick={() => {
              setBooking(lastBooking);
              setStep("success");
            }}
          >
            Lihat tiket
          </button>
        </aside>
      )}
      <form className={s.layout} onSubmit={submit} noValidate>
        <div className={s.fields}>
          <h2 id="reservasi-step" tabIndex={-1} className={s.srOnly}>
            Isi data reservasi
          </h2>

          <fieldset>
            <legend>
              <span>01</span>Data pemesan
            </legend>
            <div className={s.grid}>
              <div className={s.control}>
                <label htmlFor="res-name">Nama lengkap</label>
                <input
                  {...field("name")}
                  value={form.name}
                  onChange={(e) => set("name", e.target.value)}
                  autoComplete="name"
                />
                {error("name")}
              </div>
              <div className={s.control}>
                <label htmlFor="res-phone">Nomor WhatsApp</label>
                <input
                  {...field("phone")}
                  type="tel"
                  inputMode="tel"
                  placeholder="0812 3456 7890"
                  value={form.phone}
                  onChange={(e) => set("phone", e.target.value)}
                  autoComplete="tel"
                />
                {error("phone")}
              </div>
              <div className={`${s.control} ${s.wide}`}>
                <label htmlFor="res-email">
                  Email <small>(opsional)</small>
                </label>
                <input
                  {...field("email")}
                  type="email"
                  value={form.email}
                  onChange={(e) => set("email", e.target.value)}
                  autoComplete="email"
                />
                {error("email")}
              </div>
            </div>
          </fieldset>

          <fieldset>
            <legend>
              <span>02</span>Jadwal dan ruang
            </legend>
            <div className={s.grid}>
              <div className={s.control}>
                <label htmlFor="res-date">Tanggal acara</label>
                <input
                  {...field("date")}
                  type="date"
                  min={today ? addDays(today, 1) : undefined}
                  max={today ? addDays(today, 60) : undefined}
                  value={form.date}
                  onChange={(e) => {
                    const date = e.target.value;
                    setForm((f) => ({
                      ...f,
                      date,
                      start: startOptions(date).includes(Number(f.start))
                        ? f.start
                        : "",
                    }));
                  }}
                />
                {error("date")}
              </div>
              <div className={s.control}>
                <label htmlFor="res-start">
                  Jam ({meetingPackage.hours} jam)
                </label>
                <select
                  {...field("start")}
                  value={form.start}
                  disabled={!times.length}
                  onChange={(e) => set("start", e.target.value)}
                >
                  <option value="">
                    {times.length ? "Pilih jam" : "Pilih tanggal dulu"}
                  </option>
                  {times.map((h) => (
                    <option key={h} value={h}>
                      {timeRange(h)}
                    </option>
                  ))}
                </select>
                {error("start")}
              </div>
              <div className={s.control}>
                <label htmlFor="res-guests">Jumlah tamu</label>
                <input
                  {...field("guests")}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={meetingPackage.maxGuests}
                  placeholder={`Maks. ${meetingPackage.maxGuests}`}
                  value={form.guests}
                  onChange={(e) => set("guests", e.target.value)}
                />
                {error("guests")}
              </div>
              <div className={s.control}>
                <label htmlFor="res-purpose">Keperluan</label>
                <select
                  {...field("purpose")}
                  value={form.purpose}
                  onChange={(e) => set("purpose", e.target.value)}
                >
                  <option value="">Pilih keperluan</option>
                  {purposes.map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
                {error("purpose")}
              </div>
            </div>
            <div
              className={s.rooms}
              role="radiogroup"
              aria-label="Pilihan ruang"
            >
              {rooms.map((room) => (
                <label
                  key={room.id}
                  data-active={form.room === room.id || undefined}
                >
                  <input
                    type="radio"
                    name="room"
                    value={room.id}
                    checked={form.room === room.id}
                    onChange={() => set("room", room.id)}
                  />
                  {room.label}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset
            id="res-platters"
            tabIndex={-1}
            aria-describedby={
              errors.platters ? "res-platters-error" : undefined
            }
          >
            <legend>
              <span>03</span>Pilih {meetingPackage.platters} platter
            </legend>
            <p className={s.count} role="status">
              {platterCount}/{meetingPackage.platters} dipilih
            </p>
            {error("platters")}
            <Picker
              items={platterOptions}
              counts={platters}
              limit={meetingPackage.platters}
              onChange={(id, qty) => setPlatters((c) => ({ ...c, [id]: qty }))}
            />
          </fieldset>

          <fieldset
            id="res-drinks"
            tabIndex={-1}
            aria-describedby={errors.drinks ? "res-drinks-error" : undefined}
          >
            <legend>
              <span>04</span>Pilih {meetingPackage.drinks} minuman
            </legend>
            <p className={s.count} role="status">
              {drinkCount}/{meetingPackage.drinks} dipilih
            </p>
            {error("drinks")}
            <div className={s.tabs}>
              {drinkGroups.map((group) => {
                const n = total(
                  Object.fromEntries(
                    group.items.map((i) => [i.id, drinks[i.id] ?? 0]),
                  ),
                );
                return (
                  <button
                    key={group.id}
                    type="button"
                    aria-pressed={drinkTab === group.id}
                    onClick={() => setDrinkTab(group.id)}
                  >
                    {group.label}
                    {n > 0 && <span>{n}</span>}
                  </button>
                );
              })}
            </div>
            <Picker
              items={drinkGroups.find((g) => g.id === drinkTab)!.items}
              counts={drinks}
              limit={meetingPackage.drinks}
              onChange={(id, qty) => setDrinks((c) => ({ ...c, [id]: qty }))}
            />
          </fieldset>

          <fieldset>
            <legend>
              <span>05</span>Catatan
            </legend>
            <div className={s.control}>
              <label htmlFor="res-notes">
                Kebutuhan khusus <small>(opsional)</small>
              </label>
              <textarea
                id="res-notes"
                rows={4}
                placeholder="Misalnya susunan meja, kebutuhan proyektor, atau tambahan menu di luar paket."
                value={form.notes}
                onChange={(e) => set("notes", e.target.value)}
              />
            </div>
          </fieldset>
        </div>

        <aside className={s.summary} aria-label="Ringkasan reservasi">
          <p className={s.eyebrow}>RINGKASAN</p>
          <h3>Meeting Room lantai {meetingPackage.floor}</h3>
          <dl className={s.rows}>
            <div>
              <dt>Tanggal</dt>
              <dd>{form.date ? longDate(form.date) : "—"}</dd>
            </div>
            <div>
              <dt>Jam</dt>
              <dd>{form.start ? timeRange(Number(form.start)) : "—"}</dd>
            </div>
            <div>
              <dt>Ruang</dt>
              <dd>{roomLabel(form.room)}</dd>
            </div>
            <div>
              <dt>Platter</dt>
              <dd>
                {platterCount
                  ? picked(platterOptions, platters)
                      .map((p) => `${p.qty}× ${p.name}`)
                      .join(", ")
                  : "—"}
              </dd>
            </div>
            <div>
              <dt>Minuman</dt>
              <dd>
                {drinkCount
                  ? picked(drinkItems, drinks)
                      .map((d) => `${d.qty}× ${d.name}`)
                      .join(", ")
                  : "—"}
              </dd>
            </div>
          </dl>
          <div className={s.total}>
            <span>
              Paket {meetingPackage.hours} jam
              <small>
                Termasuk {meetingPackage.platters} platter &{" "}
                {meetingPackage.drinks} minuman
              </small>
            </span>
            <strong>{rupiah(meetingPackage.price)}</strong>
          </div>
          <button type="submit" className={s.primary}>
            Lanjut ke pembayaran
          </button>
          {showErrors && Object.keys(errors).length > 0 && (
            <p className={s.error}>Lengkapi data yang ditandai dulu.</p>
          )}
        </aside>
      </form>
    </>
  );
}
