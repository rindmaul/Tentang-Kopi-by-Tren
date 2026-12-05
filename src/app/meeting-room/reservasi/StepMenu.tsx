"use client";

import { useMemo, useState } from "react";
import { ArrowLeftIcon } from "@phosphor-icons/react";
import type { PackageSnapshot, ReservationConfig } from "@/lib/api-types";
import { configuredGroups, formatIDR, type Catalog } from "@/lib/reservation-client";
import {
  type Counts,
  type Draft,
  type PackageKind,
  type Rules,
} from "@/lib/reservation-draft";
import { GroupTabs, Picker, SectionTitle, Steps } from "./parts";
import s from "./reservasi.module.css";

export function StepMenu({
  draft,
  config,
  pkg,
  catalog,
  rules,
  subtotal,
  showError,
  onChange,
  onBack,
  onNext,
}: {
  draft: Draft;
  config: ReservationConfig;
  pkg: PackageSnapshot;
  catalog: Catalog;
  rules: Rules;
  subtotal: number;
  showError: boolean;
  onChange: (patch: Partial<Draft>) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const extras = useMemo(
    () => configuredGroups(config, catalog, "extra"),
    [config, catalog],
  );
  const [extraTab, setExtraTab] = useState(extras[0]?.id ?? "");
  const isFnb = pkg.minSpend > 0;
  const packageKind: PackageKind = isFnb ? "fnb" : "paid";
  const counts: Counts = draft.extras;
  const activeGroup = extras.find((g) => g.id === extraTab) ?? extras[0];

  const setCount = (id: string, qty: number) =>
    onChange({
      extras: { ...draft.extras, [id]: Math.max(0, qty) },
    } as Partial<Draft>);

  const remaining = Math.max(0, pkg.minSpend - subtotal);
  const progress = pkg.minSpend > 0 ? Math.min(100, (subtotal / pkg.minSpend) * 100) : 0;

  return (
    <>
      <Steps current="menu" packageKind={packageKind} />
      <button type="button" className={s.back} onClick={onBack}>
        <ArrowLeftIcon size={18} aria-hidden="true" />
        Ubah data
      </button>
      <header className={s.heading}>
        <h1 id="reservasi-step" tabIndex={-1}>
          Pilih menu
        </h1>
        <span className={s.rule} aria-hidden="true" />
        <p>
          Menu bersifat bebas — pilih makanan, camilan, minuman, dan tambahan
          sesuai selera. Belanja minimum {formatIDR(pkg.minSpend)} untuk Free
          Meeting Room By TREN.
        </p>
      </header>

      <div className={s.split}>
        <div className={s.main}>
          <SectionTitle>Menu</SectionTitle>
          <p className={s.small}>
            Terpilih <strong>{formatIDR(subtotal)}</strong>
            {isFnb && (remaining > 0 ? ` · kurang ${formatIDR(remaining)}` : "")}
            .
          </p>
          {extras.length > 0 && (
            <>
              <GroupTabs
                groups={extras}
                counts={counts}
                value={extraTab}
                onChange={setExtraTab}
              />
              <Picker
                items={activeGroup?.items ?? []}
                counts={counts}
                maxEach={rules.maxExtrasPerItem}
                priced
                onChange={setCount}
              />
            </>
          )}
          {showError && (
            <p className={s.errorText} role="alert">
              Belanja menu belum mencapai minimum {formatIDR(pkg.minSpend)}.
            </p>
          )}
        </div>

        <aside className={s.card} aria-label="Ringkasan belanjaan menu">
          <p className={s.eyebrow}>RINGKASAN BELANJAAN</p>
          <div className={s.progress} aria-hidden="true">
            <span style={{ width: `${Math.round(progress)}%` }} />
          </div>
          <p className={s.grandTotal}>
            <span>Subtotal menu</span>
            <strong>{formatIDR(subtotal)}</strong>
          </p>
          <p className={s.small}>
            {isFnb &&
              `Min. belanja ${formatIDR(pkg.minSpend)} untuk Free Meeting Room By TREN.`}
          </p>
          <button type="button" className={s.primary} onClick={onNext}>
            Lanjut ke konfirmasi
          </button>
        </aside>
      </div>
    </>
  );
}
