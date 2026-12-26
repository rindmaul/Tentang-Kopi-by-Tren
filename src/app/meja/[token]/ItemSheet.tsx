"use client";

import { useEffect, useRef, useState } from "react";
import { XIcon } from "@phosphor-icons/react";
import { MenuPhotoImage } from "@/components/MenuPhoto";
import { rupiah } from "@/content/format";
import type { TableInfo } from "@/lib/api-types";
import { unitPrice, type PricedItem } from "@/lib/order-cart";
import {
  SERVING_LABEL,
  notePlaceholder,
  type OrderCard,
} from "@/lib/order-menu";
import { Stepper } from "./parts";
import s from "./meja.module.css";

const number = new Intl.NumberFormat("id-ID");

export type SheetResult = {
  itemId: string;
  addOns: string[];
  note: string;
  quantity: number;
};

/** Lembar pilihan satu menu. Dialog bawaan menangani fokus dan tombol Esc. */
export function ItemSheet({
  card,
  table,
  items,
  onClose,
  onAdd,
}: {
  card: OrderCard;
  table: TableInfo;
  items: Map<string, PricedItem>;
  onClose: () => void;
  onAdd: (result: SheetResult) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);
  const [chosen, setChosen] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [quantity, setQuantity] = useState(1);

  const option = card.options[index];
  const { item } = option;
  const offered = (table.addOns[item.id] ?? []).flatMap((id) => {
    const addOn = items.get(id);
    return addOn ? [addOn] : [];
  });
  // Pindah sajian bisa menghilangkan tambahan yang sudah dipilih.
  const addOns = chosen.filter((id) =>
    offered.some((addOn) => addOn.id === id),
  );
  const unit = unitPrice({ itemId: item.id, addOns }, items) ?? item.price;

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      className={s.sheet}
      aria-labelledby="menu-sheet-title"
      onClose={onClose}
      onClick={(event) => {
        // Ketukan di luar isi lembar mendarat di elemen dialog itu sendiri.
        if (event.target === dialog.current) dialog.current.close();
      }}
    >
      <div className={s.sheetInner}>
        <button
          type="button"
          className={s.sheetClose}
          onClick={() => dialog.current?.close()}
          aria-label="Tutup"
        >
          <XIcon size={20} aria-hidden="true" />
        </button>
        <div className={s.sheetScroll}>
          {item.photo && (
            <div className={s.sheetPhoto}>
              <div
                className={s.sheetPhotoFrame}
                data-tile={item.photo.tile !== undefined || undefined}
              >
                <MenuPhotoImage
                  key={item.id}
                  photo={item.photo}
                  alt={`Ilustrasi penyajian ${card.name}`}
                  atlasSizes="(max-width: 560px) 300vw, 1600px"
                  singleSizes="(max-width: 560px) 100vw, 560px"
                />
              </div>
            </div>
          )}
          <div className={s.sheetBody}>
            {card.signature && <p className={s.eyebrow}>Signature kedai</p>}
            <h2 id="menu-sheet-title">{card.name}</h2>
            {item.description && <p>{item.description}</p>}

            {card.options.length > 1 && (
              <fieldset className={s.segment}>
                <legend>Sajian</legend>
                <div>
                  {card.options.map((entry, position) => (
                    <label key={entry.item.id}>
                      <input
                        type="radio"
                        name="sajian"
                        checked={position === index}
                        onChange={() => setIndex(position)}
                      />
                      <span>
                        {entry.serving && SERVING_LABEL[entry.serving]}
                        <b>{number.format(entry.item.price)}</b>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}

            {offered.length > 0 && (
              <fieldset className={s.addOns}>
                <legend>
                  Tambahan <small>opsional</small>
                </legend>
                {offered.map((addOn) => (
                  <label key={addOn.id}>
                    <input
                      type="checkbox"
                      checked={addOns.includes(addOn.id)}
                      onChange={(event) =>
                        setChosen(
                          event.target.checked
                            ? [...addOns, addOn.id]
                            : addOns.filter((id) => id !== addOn.id),
                        )
                      }
                    />
                    <span>{addOn.name}</span>
                    <span>+{number.format(addOn.price)}</span>
                  </label>
                ))}
              </fieldset>
            )}

            <label className={s.note}>
              <span>
                Catatan untuk {card.kind === "food" ? "dapur" : "barista"}{" "}
                <small>opsional</small>
              </span>
              <textarea
                rows={2}
                value={note}
                maxLength={table.limits.maxNoteLength}
                placeholder={notePlaceholder(card, option)}
                onChange={(event) => setNote(event.target.value)}
              />
            </label>
          </div>
        </div>
        <div className={s.sheetFoot}>
          <Stepper
            value={quantity}
            max={table.limits.maxQuantity}
            label={card.name}
            onChange={setQuantity}
          />
          <button
            type="button"
            className={s.primary}
            onClick={() => onAdd({ itemId: item.id, addOns, note, quantity })}
          >
            Tambah · {rupiah(unit * quantity)}
          </button>
        </div>
      </div>
    </dialog>
  );
}
