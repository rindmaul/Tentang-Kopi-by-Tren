"use client";

import { useMemo, useState } from "react";
import { ArrowLeftIcon } from "@phosphor-icons/react";
import type { PackageSnapshot, ReservationConfig } from "@/lib/api-types";
import {
  configuredGroups,
  formatIDR,
  PLATTER_ITEM,
  type Catalog,
} from "@/lib/reservation-client";
import {
  total,
  type DetailField,
  type Draft,
  type PackageKind,
  type Rules,
} from "@/lib/reservation-draft";
import { GroupTabs, LayoutPicker, Picker, SectionTitle, Steps } from "./parts";
import s from "./reservasi.module.css";

export function StepDetails({
  draft,
  config,
  catalog,
  pkg,
  packageKind,
  rules,
  errors,
  onChange,
  onBack,
  onNext,
}: {
  draft: Draft;
  config: ReservationConfig;
  catalog: Catalog;
  pkg: PackageSnapshot;
  packageKind: PackageKind;
  rules: Rules;
  errors: Partial<Record<DetailField, string>>;
  onChange: (patch: Partial<Draft>) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const drinks = useMemo(
    () => configuredGroups(config, catalog, "drink"),
    [config, catalog],
  );
  const extras = useMemo(
    () => configuredGroups(config, catalog, "extra"),
    [config, catalog],
  );
  const [drinkTab, setDrinkTab] = useState(drinks[0]?.id ?? "");
  const [extraTab, setExtraTab] = useState(extras[0]?.id ?? "");

  const setCount = (key: "drinks" | "extras", id: string, qty: number) =>
    onChange({
      [key]: { ...draft[key], [id]: Math.max(0, qty) },
    } as Partial<Draft>);

  const extraPreview =
    packageKind === "fnb"
      ? 0
      : extras
          .flatMap((group) => group.items)
          .reduce(
            (sum, item) => sum + (draft.extras[item.id] ?? 0) * item.price,
            0,
          );

  const field = (name: DetailField) =>
    errors[name] ? (
      <p className={s.errorText} role="alert">
        {errors[name]}
      </p>
    ) : null;

  const isFnb = packageKind === "fnb";

  return (
    <>
      <Steps current="details" packageKind={packageKind} />
      <button type="button" className={s.back} onClick={onBack}>
        <ArrowLeftIcon size={18} aria-hidden="true" />
        Ubah jadwal
      </button>
      <header className={s.heading}>
        <h1 id="reservasi-step" tabIndex={-1}>
          {isFnb ? "Data pemesan" : "Data & menu"}
        </h1>
        <span className={s.rule} aria-hidden="true" />
        <p>
          {isFnb
            ? "Lengkapi data pemesan. Pemilihan menu tindak lanjut di langkah berikutnya."
            : "Lengkapi data pemesan dan pilih menu yang termasuk paket."}
        </p>
      </header>

      <div className={s.split}>
        <div className={s.main}>
          <SectionTitle>Data pemesan</SectionTitle>
          <div className={s.form}>
            <label id="res-name">
              Nama lengkap
              <input
                value={draft.name}
                autoComplete="name"
                onChange={(e) => onChange({ name: e.target.value })}
              />
              {field("name")}
            </label>
            <label id="res-phone">
              WhatsApp
              <input
                value={draft.phone}
                inputMode="tel"
                autoComplete="tel"
                placeholder="0812 3456 7890"
                onChange={(e) => onChange({ phone: e.target.value })}
              />
              {field("phone")}
            </label>
            <label id="res-email">
              Email
              <input
                value={draft.email}
                type="email"
                autoComplete="email"
                onChange={(e) => onChange({ email: e.target.value })}
              />
              {field("email")}
            </label>
            <label>
              <span className={s.labelRow}>
                Instansi <span className={s.optional}>(opsional)</span>
              </span>
              <input
                value={draft.org}
                autoComplete="organization"
                onChange={(e) => onChange({ org: e.target.value })}
              />
            </label>
            <label>
              Jumlah tamu
              <input
                type="number"
                min={1}
                max={pkg.maxGuests}
                value={draft.guests}
                onChange={(e) => onChange({ guests: Number(e.target.value) })}
              />
            </label>
            <label>
              Keperluan
              <select
                value={draft.purpose}
                onChange={(e) => onChange({ purpose: e.target.value })}
              >
                <option value="">Pilih keperluan</option>
                {config.purposes.map((purpose) => (
                  <option key={purpose.id} value={purpose.id}>
                    {purpose.label}
                  </option>
                ))}
              </select>
              {field("purpose")}
            </label>
            <label>
              Catatan <span className={s.optional}>(opsional)</span>
              <textarea
                value={draft.notes}
                maxLength={rules.maxNotes}
                rows={3}
                onChange={(e) => onChange({ notes: e.target.value })}
              />
              {field("notes")}
            </label>
          </div>

          <div
            className={s.layoutField}
            id="res-layout"
            tabIndex={-1}
            aria-labelledby="res-layout-label"
          >
            <span id="res-layout-label" className={s.fieldLabel}>
              Susunan meja
            </span>
            <LayoutPicker
              layouts={config.tableLayouts}
              value={draft.layout}
              onChange={(layout) => onChange({ layout })}
            />
            {field("layout")}
          </div>

          {packageKind === "paid" && (
            <>
              <SectionTitle>Platter</SectionTitle>
              <div className={s.platterRow}>
                <span>
                  {PLATTER_ITEM.name}
                  <small>{PLATTER_ITEM.note}</small>
                </span>
                <div className={s.stepper}>
                  <button
                    type="button"
                    aria-label="Kurang platter"
                    disabled={draft.platters === 0}
                    onClick={() => onChange({ platters: draft.platters - 1 })}
                  >
                    −
                  </button>
                  <output aria-label="Jumlah platter">{draft.platters}</output>
                  <button
                    type="button"
                    aria-label="Tambah platter"
                    disabled={draft.platters >= rules.platters}
                    onClick={() => onChange({ platters: draft.platters + 1 })}
                  >
                    +
                  </button>
                </div>
              </div>
              {field("platters")}

              <SectionTitle>
                Minuman{" "}
                <span className={s.optional}>(tepat {rules.drinks})</span>
              </SectionTitle>
              <p className={s.small}>
                Dipilih {total(draft.drinks)} dari {rules.drinks}. Semua
                termasuk paket.
              </p>
              {drinks.length > 0 && (
                <>
                  <GroupTabs
                    groups={drinks}
                    counts={draft.drinks}
                    value={drinkTab}
                    onChange={setDrinkTab}
                  />
                  <Picker
                    items={drinks.find((g) => g.id === drinkTab)?.items ?? []}
                    counts={draft.drinks}
                    limit={rules.drinks}
                    onChange={(id, qty) => setCount("drinks", id, qty)}
                  />
                </>
              )}
              {field("drinks")}

              <SectionTitle>
                Menu tambahan <span className={s.optional}>(opsional)</span>
              </SectionTitle>
              {extras.length > 0 && (
                <>
                  <GroupTabs
                    groups={extras}
                    counts={draft.extras}
                    value={extraTab}
                    onChange={setExtraTab}
                  />
                  <Picker
                    items={extras.find((g) => g.id === extraTab)?.items ?? []}
                    counts={draft.extras}
                    maxEach={rules.maxExtrasPerItem}
                    priced
                    onChange={(id, qty) => setCount("extras", id, qty)}
                  />
                </>
              )}
            </>
          )}
        </div>

        <aside className={s.card} aria-label="Ringkasan sementara">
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
              <button type="button" className={s.primary} onClick={onNext}>
                Lanjut pilih menu
              </button>
            </>
          ) : (
            <>
              <p className={s.eyebrow}>RINGKASAN SEMENTARA</p>
              <dl className={s.preview}>
                <div>
                  <dt>Paket area meeting</dt>
                  <dd>{formatIDR(pkg.price)}</dd>
                </div>
                <div>
                  <dt>Menu tambahan</dt>
                  <dd>{formatIDR(extraPreview)}</dd>
                </div>
              </dl>
              <p className={s.grandTotal}>
                <span>Perkiraan total</span>
                <strong>{formatIDR(pkg.price + extraPreview)}</strong>
              </p>
              <button type="button" className={s.primary} onClick={onNext}>
                Lanjut ke konfirmasi
              </button>
            </>
          )}
        </aside>
      </div>
    </>
  );
}
