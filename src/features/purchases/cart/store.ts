'use client';

import { useMemo, useSyncExternalStore } from 'react';

import {
  type Cart,
  type CartLine,
  EMPTY_CART,
  putLine,
  removeLine,
  setLineQuantity,
} from './model';

/**
 * Sepetin durumu (WEB-023): **yalnız sekmenin belleğinde** (modül düzeyinde, şirket kimliğine göre). Panelde sayfadan
 * sayfaya geçişte (istemci gezinmesi) korunur; sayfa yenilenince, sekme kapanınca ya da çıkışta (tam sayfa geçiş)
 * silinir. Web Storage, IndexedDB, cookie ve adres kullanılmaz (WEB-004 kuralı, `features/security/secrets.test.ts`):
 * sepet kişisel veri değildir ama ortak bilgisayarda çıkıştan sonra kalmamalı, sekmeler arasında yarışmamalıdır;
 * yenilenince kaybolması bunun bilinçli bedelidir (ekranda yazar). Sunucuda (SSR) her okuma boş sepettir ve sunucu
 * hiç yazmaz: modül durumu istekler arasında paylaşılmaz.
 */
const carts = new Map<string, Cart>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function read(orgId: string): Cart {
  return carts.get(orgId) ?? EMPTY_CART;
}

function write(orgId: string, next: Cart): void {
  if (typeof window === 'undefined' || next === read(orgId)) return;
  if (next.lines.length === 0) carts.delete(orgId);
  else carts.set(orgId, next);
  for (const listener of listeners) listener();
}

/** Sepet işlemleri (bileşen dışından da; testler sepeti `clear` ile boşaltır). */
export const cartStore = {
  read,
  /** Teklifi koyar ya da adedini günceller; sepet doluysa `false`. */
  put(orgId: string, line: CartLine): boolean {
    const next = putLine(read(orgId), line);
    if (next === 'full') return false;
    write(orgId, next);
    return true;
  },
  setQuantity(orgId: string, offeringId: string, quantity: string): void {
    write(orgId, setLineQuantity(read(orgId), offeringId, quantity));
  },
  remove(orgId: string, offeringId: string): void {
    write(orgId, removeLine(read(orgId), offeringId));
  },
  clear(orgId: string): void {
    write(orgId, EMPTY_CART);
  },
};

export type CartHandle = {
  cart: Cart;
  put(line: CartLine): boolean;
  setQuantity(offeringId: string, quantity: string): void;
  remove(offeringId: string): void;
  clear(): void;
};

/** Şirketin sepeti; değişince yeniden çizer. Sunucuda ve hidrasyonda boş sepet. */
export function useCart(orgId: string): CartHandle {
  const cart = useSyncExternalStore(
    subscribe,
    () => read(orgId),
    () => EMPTY_CART,
  );
  return useMemo(
    () => ({
      cart,
      put: (line) => cartStore.put(orgId, line),
      setQuantity: (offeringId, quantity) => cartStore.setQuantity(orgId, offeringId, quantity),
      remove: (offeringId) => cartStore.remove(orgId, offeringId),
      clear: () => cartStore.clear(orgId),
    }),
    [cart, orgId],
  );
}
