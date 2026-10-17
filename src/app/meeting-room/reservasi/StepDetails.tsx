"use client";

import { useState } from "react";
import Image from "next/image";
import { ArrowLeftIcon, MinusIcon, PlusIcon } from "@phosphor-icons/react";
import {
  drinkGroups,
  extraGroups,
  meetingPackage,
  platterOptions,
  purposes,
  riceOptions,
  rooms,
  tableLayouts,
} from "@/content/reservation";
import { rupiah } from "@/content/site";
import {
  extrasTotal,
  pickedExtras,
  shortDate,
  timeRange,
  total,
  type DetailField,
  type Draft,
} from "./booking";
import { GroupTabs, Picker, PriceLines, SectionTitle, Steps } from "./parts";
import s from "./reservasi.module.css";

export function StepDetails({
  draft,
  update,
  errors,
  onBack,
  onNext,
}: {
  draft: Draft;
  update: (patch: Partial<Draft>) => void;
  errors: Partial<Record<DetailField, string>>;
  onBack: () => void;
  onNext: () => void;
}) {
  const [drinkTab, setDrinkTab] = useState(drinkGroups[0].id);
  const [extraTab, setExtraTab] = useState(extraGroups[0].id);
  const extras = pickedExtras(draft.extras);
  const platterCount = total(draft.platters);
  const riceCount = total(draft.rice);
  const drinkCount = total(draft.drinks);
  const invalid = (key: DetailField) => ({
    "aria-invalid": errors[key] ? true : undefined,
    "aria-describedby": errors[key] ? `res-${key}-error` : undefined,
  });
  const error = (key: DetailField) =>
    errors[key] && (
      <p id={`res-${key}-error`} className={s.error}>
        {errors[key]}
      </p>
    );
  const setCount =
    (key: "platters" | "rice" | "drinks" | "extras") =>
    (id: string, qty: number) =>
      update({ [key]: { ...draft[key], [id]: qty } });

  return (
    <>
      <Steps current="details" />
      <button type="button" className={s.back} onClick={onBack}>
        <ArrowLeftIcon size={18} aria-hidden="true" />
        Ubah jadwal
      </button>

      <form
        className={s.split}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          onNext();
        }}
      >
        <div className={s.main}>
          <header className={s.heading}>
            <h1 id="reservasi-step" tabIndex={-1}>
              Data pemesan
            </h1>
            <span className={s.rule} aria-hidden="true" />
            <p>
              Tidak perlu akun. Isi data kontak, lalu pilih menu yang termasuk
              paket.
            </p>
          </header>

          <div className={s.fieldGrid}>
            <div className={s.field}>
              <label htmlFor="res-name">Nama pemesan</label>
              <input
                id="res-name"
                placeholder="Nama lengkap"
                autoComplete="name"
                value={draft.name}
                onChange={(e) => update({ name: e.target.value })}
                {...invalid("name")}
              />
              {error("name")}
            </div>
            <div className={s.field}>
              <label htmlFor="res-phone">Nomor WhatsApp</label>
              <div
                className={s.prefixed}
                data-invalid={!!errors.phone || undefined}
              >
                <span aria-hidden="true">+62</span>
                <input
                  id="res-phone"
                  type="tel"
                  inputMode="tel"
                  placeholder="812 3456 7890"
                  autoComplete="tel-national"
                  value={draft.phone}
                  onChange={(e) => update({ phone: e.target.value })}
                  {...invalid("phone")}
                />
              </div>
              {error("phone")}
            </div>
            <div className={s.field}>
              <label htmlFor="res-org">
                Instansi / komunitas <small>(opsional)</small>
              </label>
              <input
                id="res-org"
                placeholder="Mis. PT Maju Bersama"
                autoComplete="organization"
                value={draft.org}
                onChange={(e) => update({ org: e.target.value })}
              />
            </div>
            <div className={s.field}>
              <label htmlFor="res-purpose">Keperluan</label>
              <select
                id="res-purpose"
                value={draft.purpose}
                onChange={(e) => update({ purpose: e.target.value })}
              >
                {purposes.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </div>
          </div>

          <div className={s.field}>
            <span id="res-guests-label">Jumlah tamu</span>
            <div className={s.guestRow}>
              <div className={s.counter}>
                <button
                  type="button"
                  aria-label="Kurangi tamu"
                  disabled={draft.guests <= 1}
                  onClick={() => update({ guests: draft.guests - 1 })}
                >
                  <MinusIcon size={18} weight="bold" aria-hidden="true" />
                </button>
                <output aria-labelledby="res-guests-label">
                  {draft.guests} orang
                </output>
                <button
                  type="button"
                  aria-label="Tambah tamu"
                  disabled={draft.guests >= meetingPackage.maxGuests}
                  onClick={() => update({ guests: draft.guests + 1 })}
                >
                  <PlusIcon size={18} weight="bold" aria-hidden="true" />
                </button>
              </div>
              <span className={s.small}>
                Maksimal {meetingPackage.maxGuests} orang untuk paket ini.
              </span>
            </div>
          </div>

          <div className={s.field}>
            <span>Susunan meja</span>
            <div className={s.chips}>
              {tableLayouts.map((layout) => (
                <button
                  key={layout}
                  type="button"
                  aria-pressed={draft.layout === layout}
                  onClick={() => update({ layout })}
                >
                  {layout}
                </button>
              ))}
            </div>
          </div>

          <div className={s.field}>
            <span>Ruang</span>
            <div className={s.chips}>
              {rooms.map((room) => (
                <button
                  key={room.id}
                  type="button"
                  aria-pressed={draft.room === room.id}
                  onClick={() => update({ room: room.id })}
                >
                  {room.label}
                </button>
              ))}
            </div>
          </div>

          <section
            id="res-platters"
            tabIndex={-1}
            className={s.menuBlock}
            aria-describedby={
              errors.platters ? "res-platters-error" : undefined
            }
          >
            <SectionTitle>
              Platter <small>(maks. {meetingPackage.platters} piring)</small>
            </SectionTitle>
            <p className={s.counterNote} role="status">
              {platterCount}/{meetingPackage.platters} piring · tiap piring sudah
              termasuk 4 camilan
            </p>
            {error("platters")}
            <Picker
              items={platterOptions}
              counts={draft.platters}
              limit={meetingPackage.platters}
              onChange={setCount("platters")}
            />
          </section>

          <section
            id="res-rice"
            tabIndex={-1}
            className={s.menuBlock}
            aria-describedby={errors.rice ? "res-rice-error" : undefined}
          >
            <SectionTitle>Rice Platter</SectionTitle>
            <p className={s.counterNote} role="status">
              Pilih minimal {meetingPackage.riceMin} · sudah termasuk paket
            </p>
            {error("rice")}
            <Picker
              items={riceOptions}
              counts={draft.rice}
              maxEach={meetingPackage.riceMin}
              onChange={setCount("rice")}
            />
          </section>

          <section
            id="res-drinks"
            tabIndex={-1}
            className={s.menuBlock}
            aria-describedby={errors.drinks ? "res-drinks-error" : undefined}
          >
            <SectionTitle>Pilih {meetingPackage.drinks} minuman</SectionTitle>
            <p className={s.counterNote} role="status">
              {drinkCount}/{meetingPackage.drinks} dipilih · termasuk paket
            </p>
            {error("drinks")}
            <GroupTabs
              groups={drinkGroups}
              counts={draft.drinks}
              value={drinkTab}
              onChange={setDrinkTab}
            />
            <Picker
              items={drinkGroups.find((g) => g.id === drinkTab)!.items}
              counts={draft.drinks}
              limit={meetingPackage.drinks}
              onChange={setCount("drinks")}
            />
          </section>

          <section className={s.menuBlock}>
            <SectionTitle>
              Menu tambahan <small>(opsional)</small>
            </SectionTitle>
            <p className={s.counterNote} role="status">
              {extras.length
                ? `${total(draft.extras)} item · +${rupiah(extrasTotal(extras))}`
                : "Tambah makanan atau minuman di luar paket. Harganya ikut ditambahkan ke total."}
            </p>
            <GroupTabs
              groups={extraGroups}
              counts={draft.extras}
              value={extraTab}
              onChange={setExtraTab}
            />
            <Picker
              items={extraGroups.find((g) => g.id === extraTab)!.items}
              counts={draft.extras}
              maxEach={meetingPackage.maxExtraPerItem}
              priced
              onChange={setCount("extras")}
            />
          </section>

          <div className={s.field}>
            <label htmlFor="res-notes">
              Catatan <small>(opsional)</small>
            </label>
            <textarea
              id="res-notes"
              rows={3}
              placeholder="Mis. butuh kabel HDMI, ada tamu yang datang lebih awal"
              value={draft.notes}
              onChange={(e) => update({ notes: e.target.value })}
            />
          </div>
        </div>

        <aside className={s.card} aria-label="Ringkasan reservasi">
          <div className={s.packageHead}>
            <div className={s.thumb}>
              <Image
                src="/images/tentang-kopi-gallery/suasana-kedai.jpeg"
                alt=""
                fill
                sizes="72px"
              />
            </div>
            <div>
              <strong>Paket Area Lantai {meetingPackage.floor}</strong>
              <span>
                {meetingPackage.hours} jam · maks. {meetingPackage.maxGuests}{" "}
                orang
              </span>
            </div>
          </div>
          <dl className={s.summary}>
            <div>
              <dt>Tanggal</dt>
              <dd>{shortDate(draft.date)}</dd>
            </div>
            <div>
              <dt>Jam</dt>
              <dd>{timeRange(draft.start!)}</dd>
            </div>
            <div>
              <dt>Tamu</dt>
              <dd>{draft.guests} orang</dd>
            </div>
            <div>
              <dt>Platter</dt>
              <dd>
                {platterCount}/{meetingPackage.platters} piring
              </dd>
            </div>
            <div>
              <dt>Rice platter</dt>
              <dd>{riceCount} pilihan</dd>
            </div>
            <div>
              <dt>Minuman</dt>
              <dd>
                {drinkCount}/{meetingPackage.drinks}
              </dd>
            </div>
          </dl>
          <PriceLines extras={extras} />
          <button type="submit" className={s.primary}>
            Lanjut ke konfirmasi
          </button>
          {Object.keys(errors).length > 0 && (
            <p className={s.error}>Lengkapi data yang ditandai dulu.</p>
          )}
        </aside>
      </form>
    </>
  );
}
