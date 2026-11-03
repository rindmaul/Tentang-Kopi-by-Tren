"use client";

import { useState } from "react";
import {
  CaretLeftIcon,
  CaretRightIcon,
  CheckIcon,
  MinusIcon,
  PlusIcon,
} from "@phosphor-icons/react";
import {
  rupiah,
  type MenuCategory,
  type MenuItem,
} from "@/content/reservation-data";
import { meetingPackage } from "@/content/reservation";
import {
  bookingWindow,
  extrasTotal,
  groupCount,
  isoDate,
  longDate,
  parseDate,
  total,
  type Counts,
  type Extra,
  type Step,
} from "./booking";
import s from "./reservasi.module.css";

export function SectionTitle({
  children,
  as: Tag = "h2",
}: {
  children: React.ReactNode;
  as?: "h2" | "h3";
}) {
  return (
    <div className={s.sectionTitle}>
      <Tag>{children}</Tag>
      <span aria-hidden="true" />
    </div>
  );
}

const stepLabels: [Step, string][] = [
  ["schedule", "Jadwal"],
  ["details", "Data & menu"],
  ["review", "Konfirmasi"],
];

export function Steps({ current }: { current: Step }) {
  const index = stepLabels.findIndex(([id]) => id === current);
  return (
    <ol className={s.steps} aria-label="Langkah reservasi">
      {stepLabels.map(([id, label], i) => (
        <li
          key={id}
          data-state={i < index ? "done" : i === index ? "current" : undefined}
          aria-current={i === index ? "step" : undefined}
        >
          <span>
            {i < index ? (
              <CheckIcon size={14} weight="bold" aria-hidden="true" />
            ) : (
              i + 1
            )}
          </span>
          {label}
        </li>
      ))}
    </ol>
  );
}

const weekdays = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

export function Calendar({
  today,
  value,
  onChange,
}: {
  today: string;
  value: string;
  onChange: (date: string) => void;
}) {
  const [offset, setOffset] = useState(0);
  if (!today) return <div className={s.calendarSkeleton} />;
  const { min, max } = bookingWindow(today);
  const base = parseDate(min);
  const first = new Date(base.getFullYear(), base.getMonth() + offset, 1);
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const blanks = (first.getDay() + 6) % 7;
  const lastMonth = parseDate(max);
  const canNext =
    first.getFullYear() * 12 + first.getMonth() <
    lastMonth.getFullYear() * 12 + lastMonth.getMonth();
  return (
    <div className={s.calendar}>
      <div className={s.calendarHead}>
        <h3 aria-live="polite">
          {new Intl.DateTimeFormat("id-ID", {
            month: "long",
            year: "numeric",
          }).format(first)}
        </h3>
        <div>
          <button
            type="button"
            aria-label="Bulan sebelumnya"
            disabled={offset === 0}
            onClick={() => setOffset(offset - 1)}
          >
            <CaretLeftIcon size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Bulan berikutnya"
            disabled={!canNext}
            onClick={() => setOffset(offset + 1)}
          >
            <CaretRightIcon size={18} aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className={s.weekdays} aria-hidden="true">
        {weekdays.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div className={s.days}>
        {Array.from({ length: blanks }, (_, i) => (
          <span key={`blank-${i}`} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const iso = isoDate(
            new Date(first.getFullYear(), first.getMonth(), i + 1),
          );
          const out = iso < min || iso > max;
          return (
            <button
              key={iso}
              type="button"
              disabled={out}
              aria-pressed={iso === value}
              aria-label={longDate(iso)}
              onClick={() => onChange(iso)}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function Picker({
  items,
  counts,
  limit = Infinity,
  maxEach = Infinity,
  priced = false,
  onChange,
}: {
  items: MenuItem[];
  counts: Counts;
  limit?: number;
  maxEach?: number;
  priced?: boolean;
  onChange: (id: string, qty: number) => void;
}) {
  const full = total(counts) >= limit;
  return (
    <ul className={s.picker}>
      {items.map((item) => {
        const qty = counts[item.id] ?? 0;
        return (
          <li key={item.id} data-active={qty > 0 || undefined}>
            <span>
              {item.name}
              {priced && <small>{rupiah(item.price)}</small>}
              {!priced && item.note && <small>{item.note}</small>}
            </span>
            <div className={s.stepper}>
              <button
                type="button"
                aria-label={`Kurangi ${item.name}`}
                disabled={qty === 0}
                onClick={() => onChange(item.id, qty - 1)}
              >
                <MinusIcon size={14} weight="bold" aria-hidden="true" />
              </button>
              <output aria-label={`Jumlah ${item.name}`}>{qty}</output>
              <button
                type="button"
                aria-label={`Tambah ${item.name}`}
                disabled={full || qty >= maxEach}
                onClick={() => onChange(item.id, qty + 1)}
              >
                <PlusIcon size={14} weight="bold" aria-hidden="true" />
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function GroupTabs({
  groups,
  counts,
  value,
  onChange,
}: {
  groups: MenuCategory[];
  counts: Counts;
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className={s.chips}>
      {groups.map((group) => {
        const n = groupCount(group, counts);
        return (
          <button
            key={group.id}
            type="button"
            aria-pressed={value === group.id}
            onClick={() => onChange(group.id)}
          >
            {group.label}
            {n > 0 && <span className={s.badge}>{n}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function PriceLines({
  extras,
  totalLabel = "Total",
}: {
  extras: Extra[];
  totalLabel?: string;
}) {
  return (
    <div className={s.prices}>
      <dl>
        <div>
          <dt>Paket Area Lantai {meetingPackage.floor}</dt>
          <dd>{rupiah(meetingPackage.price)}</dd>
        </div>
        <div className={s.muted}>
          <dt>
            {meetingPackage.drinks} minuman · {meetingPackage.platters} piring
            platter
          </dt>
          <dd>Termasuk</dd>
        </div>
        {extras.map((e) => (
          <div key={e.name}>
            <dt>
              {e.qty}× {e.name}
            </dt>
            <dd>{rupiah(e.price * e.qty)}</dd>
          </div>
        ))}
      </dl>
      <p className={s.grandTotal}>
        <span>{totalLabel}</span>
        <strong>{rupiah(meetingPackage.price + extrasTotal(extras))}</strong>
      </p>
    </div>
  );
}
