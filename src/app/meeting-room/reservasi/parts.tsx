"use client";

import { useState } from "react";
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

function LayoutDiagram({ id }: { id: string }) {
  const line = {
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.4,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  const chair = (cx: number, cy: number, key: string) => (
    <rect
      key={key}
      x={cx - 3}
      y={cy - 2.5}
      width="6"
      height="5"
      rx="1.4"
      fill="currentColor"
      opacity="0.55"
    />
  );

  if (id === "Boardroom") {
    return (
      <svg viewBox="0 0 120 80" aria-hidden="true">
        <rect x="28" y="26" width="64" height="28" rx="7" {...line} />
        {[38, 54, 70, 86].map((x) => chair(x, 18, `t${x}`))}
        {[38, 54, 70, 86].map((x) => chair(x, 62, `b${x}`))}
        {[32, 48].map((y) => chair(19, y, `l${y}`))}
        {[32, 48].map((y) => chair(101, y, `r${y}`))}
      </svg>
    );
  }
  if (id === "Parallel") {
    return (
      <svg viewBox="0 0 120 80" aria-hidden="true">
        <rect x="22" y="16" width="28" height="48" rx="5" {...line} />
        <rect x="70" y="16" width="28" height="48" rx="5" {...line} />
        {[26, 40, 54].map((y) => chair(14, y, `l${y}`))}
        {[26, 40, 54].map((y) => chair(106, y, `r${y}`))}
        {[30, 46, 62].map((y) => chair(60, y, `m${y}`))}
      </svg>
    );
  }
  if (id === "Classroom") {
    return (
      <svg viewBox="0 0 120 80" aria-hidden="true">
        <rect x="42" y="9" width="36" height="6" rx="2" {...line} />
        {[26, 44, 62].map((y) =>
          [24, 52, 80].map((x) => (
            <g key={`${x}-${y}`}>
              <rect x={x} y={y} width="18" height="7" rx="2" {...line} />
              {chair(x + 9, y + 13, `c${x}-${y}`)}
            </g>
          )),
        )}
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 120 80" aria-hidden="true">
      <path d="M30 18v34a7 7 0 0 0 7 7h46a7 7 0 0 0 7-7V18" {...line} />
      {chair(30, 11, "tl")}
      {chair(90, 11, "tr")}
      {[30, 46].map((y) => chair(18, y, `l${y}`))}
      {[30, 46].map((y) => chair(102, y, `r${y}`))}
      {[42, 60, 78].map((x) => chair(x, 68, `b${x}`))}
    </svg>
  );
}

// LayoutPicker memakai tombol radio visual supaya denah susunan meja terlihat
// sebelum dipilih, sesuatu yang tidak bisa dilakukan <select> bawaan.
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
    <div
      className={s.layoutGrid}
      role="radiogroup"
      aria-label="Susunan meja"
    >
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
            <LayoutDiagram id={layout.id} />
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
