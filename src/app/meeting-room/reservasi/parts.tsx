"use client";

import { useState } from "react";
import Image from "next/image";
import {
  CaretLeftIcon,
  CaretRightIcon,
  CheckIcon,
  MinusIcon,
  PlusIcon,
} from "@phosphor-icons/react";
import type { QuoteItem } from "@/lib/api-types";
import { formatIDR } from "@/lib/reservation-client";
import {
  isoDate,
  longDate,
  parseDate,
  total,
  type Counts,
  type PackageKind,
  type Step,
} from "@/lib/reservation-draft";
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

const paidSteps: [Step, string][] = [
  ["schedule", "Jadwal"],
  ["details", "Data & menu"],
  ["review", "Konfirmasi"],
];

const fnbSteps: [Step, string][] = [
  ["schedule", "Jadwal"],
  ["details", "Data"],
  ["menu", "Menu"],
  ["review", "Konfirmasi"],
];

export function Steps({
  current,
  packageKind = "paid",
}: {
  current: Step;
  packageKind?: PackageKind;
}) {
  const stepLabels = packageKind === "fnb" ? fnbSteps : paidSteps;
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

// Calendar hanya membatasi tanggal sesuai jendela dari server.
export function Calendar({
  min,
  max,
  value,
  onChange,
}: {
  min: string;
  max: string;
  value: string;
  onChange: (date: string) => void;
}) {
  const [offset, setOffset] = useState(0);
  if (!min || !max) return <div className={s.calendarSkeleton} />;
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

function layoutImageSrc(id: string) {
  switch (id) {
    case "Boardroom":
      return "/images/meeting-room-layouts/boardroom.jpeg";
    case "Parallel":
      return "/images/meeting-room-layouts/parallel.jpeg";
    case "Classroom":
      return "/images/meeting-room-layouts/classroom.png";
    case "Latter U":
    default:
      return "/images/meeting-room-layouts/latter-u.jpeg";
  }
}

// LayoutPicker memakai tombol radio visual dengan foto susunan meja dan nama
// layout, sesuatu yang tidak bisa dilakukan <select> bawaan.
export function LayoutPicker({
  layouts,
  value,
  onChange,
}: {
  layouts: { id: string; label: string }[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className={s.layoutGrid} role="radiogroup" aria-label="Susunan meja">
      {layouts.map((layout) => (
        <button
          key={layout.id}
          type="button"
          role="radio"
          aria-checked={value === layout.id}
          className={s.layoutOption}
          onClick={() => onChange(layout.id)}
        >
          <span className={s.layoutPreview}>
            <Image src={layoutImageSrc(layout.id)} alt="" fill sizes="132px" />
          </span>
          <span>{layout.label}</span>
        </button>
      ))}
    </div>
  );
}

export type PickerItem = {
  id: string;
  name: string;
  price?: number;
  note?: string;
};

export function Picker({
  items,
  counts,
  limit = Infinity,
  maxEach = Infinity,
  priced = false,
  onChange,
}: {
  items: PickerItem[];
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
              {priced && item.price !== undefined && (
                <small>{formatIDR(item.price)}</small>
              )}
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
  groups: { id: string; label: string; items: { id: string }[] }[];
  counts: Counts;
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className={s.chips}>
      {groups.map((group) => {
        const n = group.items.reduce(
          (sum, item) => sum + (counts[item.id] ?? 0),
          0,
        );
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

// PriceLines menampilkan rincian otoritatif dari server (quote atau reservasi).
export function PriceLines({
  packageLabel,
  packagePrice,
  packagePriceLabel,
  includedLabel,
  includedValue = "Termasuk",
  items,
  total,
  totalLabel = "Total",
}: {
  packageLabel: string;
  packagePrice: number;
  packagePriceLabel?: string;
  includedLabel: string;
  includedValue?: string;
  items: QuoteItem[];
  total: number;
  totalLabel?: string;
}) {
  return (
    <div className={s.prices}>
      <dl>
        <div>
          <dt>{packageLabel}</dt>
          <dd>{packagePriceLabel ?? formatIDR(packagePrice)}</dd>
        </div>
        <div className={s.muted}>
          <dt>{includedLabel}</dt>
          <dd>{includedValue}</dd>
        </div>
        {items
          .filter((item) => item.chargedQuantity > 0)
          .map((item) => (
            <div key={`${item.selection}-${item.itemId}`}>
              <dt>
                {item.chargedQuantity}× {item.name}
              </dt>
              <dd>{formatIDR(item.lineTotal)}</dd>
            </div>
          ))}
      </dl>
      <p className={s.grandTotal}>
        <span>{totalLabel}</span>
        <strong>{formatIDR(total)}</strong>
      </p>
    </div>
  );
}
