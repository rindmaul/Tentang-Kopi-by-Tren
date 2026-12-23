"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  CaretRightIcon,
  MagnifyingGlassIcon,
  PlusIcon,
} from "@phosphor-icons/react";
import { MenuPhotoImage } from "@/components/MenuPhoto";
import { rupiah } from "@/content/format";
import { featuredPhoto } from "@/content/menu-layout";
import type { TableInfo, TableOrder } from "@/lib/api-types";
import {
  cartCount,
  cartTotal,
  type Cart,
  type PricedItem,
} from "@/lib/order-cart";
import {
  SERVING_LABEL,
  searchOrderMenu,
  type OrderCard,
  type OrderSection,
} from "@/lib/order-menu";
import { ItemSheet, type SheetResult } from "./ItemSheet";
import { ActiveOrder, AppBar } from "./parts";
import s from "./meja.module.css";

const number = new Intl.NumberFormat("id-ID");

function Price({ card }: { card: OrderCard }) {
  if (card.options.length === 1)
    return (
      <span className={s.price}>
        {number.format(card.options[0].item.price)}
      </span>
    );
  return (
    <span className={s.price}>
      {card.options.map((option, index) => (
        <span key={option.item.id}>
          {index > 0 && <i aria-hidden="true"> · </i>}
          <i>{option.serving && SERVING_LABEL[option.serving]}</i>{" "}
          {number.format(option.item.price)}
        </span>
      ))}
    </span>
  );
}

function MenuRow({
  card,
  quantity,
  onPick,
}: {
  card: OrderCard;
  quantity: number;
  onPick: (card: OrderCard) => void;
}) {
  const { item } = card.options[0];
  return (
    <li className={s.row} data-extra={card.kind === "extra" || undefined}>
      <button type="button" className={s.rowMain} onClick={() => onPick(card)}>
        {item.photo && (
          <span className={s.thumb}>
            <MenuPhotoImage
              photo={item.photo}
              alt=""
              atlasSizes="216px"
              singleSizes="72px"
            />
          </span>
        )}
        <span className={s.rowText}>
          <span className={s.rowName}>
            {card.name}
            {card.signature && <span className={s.tag}>Signature</span>}
          </span>
          {item.description && (
            <span className={s.rowDesc}>{item.description}</span>
          )}
          <Price card={card} />
        </span>
      </button>
      <button
        type="button"
        className={s.addButton}
        data-count={quantity || undefined}
        onClick={() => onPick(card)}
        aria-label={
          quantity
            ? `Tambah ${card.name}, sudah ${quantity} di pesanan`
            : `Tambah ${card.name}`
        }
      >
        {quantity ? quantity : <PlusIcon size={20} aria-hidden="true" />}
      </button>
    </li>
  );
}

export function MenuView({
  table,
  catalog,
  cart,
  active,
  onOpenActive,
  onBack,
  onCart,
  onAdd,
}: {
  table: TableInfo;
  catalog: { sections: OrderSection[]; items: Map<string, PricedItem> };
  cart: Cart;
  active?: TableOrder;
  onOpenActive: () => void;
  onBack: () => void;
  onCart: () => void;
  onAdd: (input: SheetResult, label: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [current, setCurrent] = useState(catalog.sections[0]?.id ?? "");
  const [picked, setPicked] = useState<OrderCard | null>(null);
  const tabs = useRef<HTMLElement>(null);
  const searching = query.trim() !== "";

  const sections = useMemo(
    () => searchOrderMenu(catalog.sections, query),
    [catalog.sections, query],
  );
  const signature = useMemo(
    () =>
      catalog.sections
        .flatMap((section) => section.cards)
        .find((card) => card.signature),
    [catalog.sections],
  );
  const quantities = useMemo(() => {
    const byItem = new Map<string, number>();
    for (const line of cart.lines)
      byItem.set(line.itemId, (byItem.get(line.itemId) ?? 0) + line.quantity);
    return byItem;
  }, [cart.lines]);
  const quantityOf = (card: OrderCard) =>
    card.options.reduce(
      (sum, option) => sum + (quantities.get(option.item.id) ?? 0),
      0,
    );

  // Tab mengikuti section yang sedang dibaca.
  useEffect(() => {
    if (searching) return;
    const targets = document.querySelectorAll<HTMLElement>("[data-section]");
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          if (entry.isIntersecting)
            setCurrent((entry.target as HTMLElement).dataset.section ?? "");
      },
      { rootMargin: "-140px 0px -70% 0px" },
    );
    targets.forEach((target) => observer.observe(target));
    return () => observer.disconnect();
  }, [searching, sections]);

  useEffect(() => {
    const nav = tabs.current;
    const tab = nav?.querySelector<HTMLElement>("[aria-current='true']");
    if (!nav || !tab) return;
    nav.scrollTo({ left: tab.offsetLeft - 16, behavior: "smooth" });
  }, [current]);

  function pick(card: OrderCard) {
    // Tambahan tidak punya pilihan, jadi langsung masuk pesanan.
    if (card.kind === "extra") {
      onAdd({ itemId: card.key, addOns: [], note: "", quantity: 1 }, card.name);
      return;
    }
    setPicked(card);
  }

  const count = cartCount(cart.lines);
  const signaturePhoto = signature
    ? featuredPhoto(signature.options[0].item)
    : undefined;

  return (
    <>
      <AppBar
        title="Menu"
        kicker="Tentang Kopi by TREN"
        onBack={onBack}
        backLabel="Kembali ke halaman meja"
      >
        <span className={s.tableChip}>{table.table.label}</span>
      </AppBar>

      <div className={s.menuTop}>
        {active && <ActiveOrder order={active} onOpen={onOpenActive} />}
        <label className={s.search}>
          <MagnifyingGlassIcon size={20} aria-hidden="true" />
          <span className={s.srOnly}>Cari menu</span>
          <input
            type="search"
            value={query}
            placeholder="Cari kopi, makanan, camilan"
            autoComplete="off"
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      </div>

      {!searching && (
        <nav className={s.tabs} aria-label="Kategori menu" ref={tabs}>
          {catalog.sections.map((section) => (
            <a
              key={section.id}
              href={`#menu-${section.id}`}
              aria-current={current === section.id ? "true" : undefined}
              onClick={(event) => {
                // Riwayat tetap bersih: tombol kembali tidak menelusuri tab.
                event.preventDefault();
                document
                  .getElementById(`menu-${section.id}`)
                  ?.scrollIntoView({ block: "start" });
              }}
            >
              {section.label}
            </a>
          ))}
        </nav>
      )}

      <div className={s.menuBody} data-bar={count > 0 || undefined}>
        {!searching && signature && (
          <button
            type="button"
            className={s.signature}
            onClick={() => pick(signature)}
          >
            <span className={s.signaturePhoto}>
              {signaturePhoto && (
                <MenuPhotoImage
                  photo={signaturePhoto}
                  alt=""
                  atlasSizes="1600px"
                  singleSizes="(max-width: 560px) 100vw, 560px"
                />
              )}
            </span>
            <span className={s.signatureText}>
              <span className={s.eyebrow}>Signature kedai</span>
              <span className={s.signatureName}>{signature.name}</span>
              <span>{signature.options[0].item.description}</span>
              <span className={s.signatureRow}>
                <strong>{rupiah(signature.options[0].item.price)}</strong>
                <span className={s.signatureAdd}>
                  <PlusIcon size={16} aria-hidden="true" />
                  Tambah
                </span>
              </span>
            </span>
          </button>
        )}

        {sections.map((section) => (
          <section
            key={section.id}
            id={`menu-${section.id}`}
            className={s.section}
            data-section={section.id}
            aria-labelledby={`menu-${section.id}-title`}
          >
            <header>
              <h2 id={`menu-${section.id}-title`}>{section.label}</h2>
              <span>{section.cards.length} menu</span>
            </header>
            {!searching && section.description && <p>{section.description}</p>}
            <ul>
              {section.cards.map((card) => (
                <MenuRow
                  key={card.key}
                  card={card}
                  quantity={quantityOf(card)}
                  onPick={pick}
                />
              ))}
            </ul>
          </section>
        ))}
        {sections.length === 0 && (
          <p className={s.noResult} role="status">
            Tidak ada menu yang cocok dengan “{query.trim()}”. Coba kata lain.
          </p>
        )}
        <p className={s.menuFoot}>
          Foto merupakan ilustrasi penyajian. Harga dalam rupiah.
        </p>
      </div>

      {count > 0 && (
        <div className={s.cartBar}>
          <button type="button" onClick={onCart}>
            <span className={s.cartCount}>{count}</span>
            <span className={s.cartText}>
              <strong>{rupiah(cartTotal(cart.lines, catalog.items))}</strong>
              <small>
                {count} item · {table.table.label}
              </small>
            </span>
            <span className={s.cartGo}>
              Lihat pesanan
              <CaretRightIcon size={16} aria-hidden="true" />
            </span>
          </button>
        </div>
      )}

      {picked && (
        <ItemSheet
          key={picked.key}
          card={picked}
          table={table}
          items={catalog.items}
          onClose={() => setPicked(null)}
          onAdd={(result) => {
            setPicked(null);
            onAdd(result, picked.name);
          }}
        />
      )}
    </>
  );
}
