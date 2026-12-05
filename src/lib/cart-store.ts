import { useMemo, useSyncExternalStore } from "react";
import { EMPTY_CART, parseCart, serializeCart, type Cart } from "./order-cart";

// Keranjang disimpan per meja di localStorage, supaya refresh atau pindah ke
// aplikasi e-wallet tidak menghapus pilihan. Tidak ada data pembayaran di sini.

type CartStore = {
  subscribe: (listener: () => void) => () => void;
  get: () => Cart;
  update: (change: (cart: Cart) => Cart) => void;
};

const stores = new Map<string, CartStore>();

function createStore(key: string): CartStore {
  const listeners = new Set<() => void>();
  let current: Cart | null = null;

  const read = () => {
    try {
      return parseCart(window.localStorage.getItem(key), Date.now());
    } catch {
      return EMPTY_CART;
    }
  };
  const notify = () => listeners.forEach((listener) => listener());
  // Tab lain dengan meja yang sama mengubah keranjang.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== key) return;
    current = read();
    notify();
  };

  return {
    subscribe(listener) {
      if (listeners.size === 0) window.addEventListener("storage", onStorage);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0)
          window.removeEventListener("storage", onStorage);
      };
    },
    get() {
      current ??= read();
      return current;
    },
    update(change) {
      const before = this.get();
      const next = change(before);
      if (next === before) return;
      current = next;
      try {
        window.localStorage.setItem(key, serializeCart(next, Date.now()));
      } catch {
        // Mode privat: keranjang tetap jalan selama halaman terbuka.
      }
      notify();
    },
  };
}

export function useCart(token: string) {
  const store = useMemo(() => {
    const key = `tentang-kopi:pesan:${token}`;
    const existing = stores.get(key) ?? createStore(key);
    stores.set(key, existing);
    return existing;
  }, [token]);
  const cart = useSyncExternalStore(
    store.subscribe,
    () => store.get(),
    () => EMPTY_CART,
  );
  const update = useMemo(
    () => (change: (cart: Cart) => Cart) => store.update(change),
    [store],
  );
  return { cart, update, peek: store.get };
}
