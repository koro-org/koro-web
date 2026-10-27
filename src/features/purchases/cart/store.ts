'use client';

import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { z } from 'zod';

import type { IdempotencyAttempt, IdempotencyPersistence } from '@/lib/idempotency';

import {
  type Cart,
  CART_MAX_LINES,
  type CartLine,
  EMPTY_CART,
  putLine,
  removeLine,
  setLineQuantity,
} from './model';

/**
 * Sepetin durumu (WEB-023; Q-30, WEB-028): sekmenin belleğinde (modül düzeyinde, şirket kimliğine göre) ve aynı
 * sekmenin `sessionStorage`'ında. Sayfa yenilenince sepet geri gelir; sekme kapanınca tarayıcı siler, çıkışta
 * (`clearAll`, `LogoutButton`) ve başka şirketin paneline geçince (`useCart` → `activate`) bu modül siler.
 *
 * Tarayıcı deposu yasağının (`features/security/secrets.test.ts`) **tek, adlandırılmış istisnası** bu modüldür ve
 * yazılan kaydın şeması sabittir (`store.test.ts`): `lines[]` = yalnız `offering_id`, `quantity` (kullanıcının yazdığı
 * metin), `title` (katalogdaki teklif başlığı); tutar ve kişisel veri yok. `attempt` = sonucu henüz onaylanmamış
 * sipariş denemesinin `Idempotency-Key`'i ve bağlı olduğu gövde (yenilemeden sonra yeniden deneme aynı anahtarı taşır,
 * Go ilk yanıtı yeniden oynatır: çift sipariş olmaz; DECISIONS-LOG WEB-028). Okunan kayıt şemaya uymuyorsa silinir.
 * Depo yoksa ya da hata verirse (gizli pencere, kota, engelli site verisi) sepet yalnız bellekte yaşar.
 * Sunucuda (SSR) her okuma boş sepettir ve sunucu hiç yazmaz: modül durumu istekler arasında paylaşılmaz.
 */
const STORAGE_PREFIX = 'koro.cart.v1.';
const storageKey = (orgId: string) => `${STORAGE_PREFIX}${orgId}`;

/** Depoya yazılan kaydın şeması (fazla alan → kayıt geçersiz). */
export const storedCartSchema = z.strictObject({
  lines: z
    .array(
      z.strictObject({
        offering_id: z.uuid(),
        quantity: z.string().max(16),
        title: z.string().max(500),
      }),
    )
    .min(1)
    .max(CART_MAX_LINES),
  attempt: z
    .strictObject({
      key: z.string().regex(/^[A-Za-z0-9_-]{8,255}$/),
      body: z.string().max(20_000),
    })
    .optional(),
});
export type StoredCart = z.infer<typeof storedCartSchema>;

const carts = new Map<string, Cart>();
const attempts = new Map<string, IdempotencyAttempt>();
/** Deposu bu sekmede bir kez okunmuş şirketler. */
const loaded = new Set<string>();
const listeners = new Set<() => void>();

function storage(): Storage | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
}

function storedKeys(store: Storage): string[] {
  const keys: string[] = [];
  for (let i = 0; i < store.length; i += 1) {
    const key = store.key(i);
    if (key?.startsWith(STORAGE_PREFIX)) keys.push(key);
  }
  return keys;
}

function removeStored(keys: (store: Storage) => string[]): void {
  const store = storage();
  if (!store) return;
  try {
    for (const key of keys(store)) store.removeItem(key);
  } catch {
    // Depo erişilemez: bellekteki durum yine silinir.
  }
}

/** Şirketin kaydını depodan belleğe bir kez alır (yalnız tarayıcıda). */
function load(orgId: string): void {
  if (loaded.has(orgId) || typeof window === 'undefined') return;
  loaded.add(orgId);
  const store = storage();
  if (!store) return;
  try {
    const raw = store.getItem(storageKey(orgId));
    if (raw === null) return;
    const parsed = storedCartSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) {
      store.removeItem(storageKey(orgId));
      return;
    }
    carts.set(orgId, {
      lines: parsed.data.lines.map((l) => ({
        offeringId: l.offering_id,
        quantity: l.quantity,
        title: l.title,
      })),
    });
    if (parsed.data.attempt) attempts.set(orgId, parsed.data.attempt);
  } catch {
    try {
      store.removeItem(storageKey(orgId));
    } catch {
      // Depo erişilemez: sepet yalnız bellekte.
    }
  }
}

/** Belleği depoya yazar; boş sepet kaydı siler. */
function persist(orgId: string): void {
  const store = storage();
  if (!store) return;
  const cart = carts.get(orgId);
  try {
    if (!cart) {
      store.removeItem(storageKey(orgId));
      return;
    }
    const record: StoredCart = {
      lines: cart.lines.map((l) => ({
        offering_id: l.offeringId,
        quantity: l.quantity,
        title: l.title,
      })),
    };
    const attempt = attempts.get(orgId);
    if (attempt) record.attempt = { key: attempt.key, body: attempt.body };
    store.setItem(storageKey(orgId), JSON.stringify(record));
  } catch {
    // Kota ya da engelli depo: sepet yalnız bellekte.
  }
}

function notify(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function read(orgId: string): Cart {
  load(orgId);
  return carts.get(orgId) ?? EMPTY_CART;
}

function write(orgId: string, next: Cart): void {
  if (typeof window === 'undefined' || next === read(orgId)) return;
  if (next.lines.length === 0) {
    carts.delete(orgId);
    attempts.delete(orgId);
  } else carts.set(orgId, next);
  persist(orgId);
  notify();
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
  /** Başka şirketin paneline geçildi: öteki şirketlerin sepetleri (bellek + depo) silinir. */
  activate(orgId: string): void {
    if (typeof window === 'undefined') return;
    const others = [...new Set([...carts.keys(), ...attempts.keys()])].filter((id) => id !== orgId);
    removeStored((store) => storedKeys(store).filter((key) => key !== storageKey(orgId)));
    for (const id of others) {
      carts.delete(id);
      attempts.delete(id);
      loaded.delete(id);
    }
    if (others.length > 0) notify();
  },
  /** Çıkış: bütün sepetler (bellek + depo) silinir. */
  clearAll(): void {
    removeStored(storedKeys);
    carts.clear();
    attempts.clear();
    loaded.clear();
    notify();
  },
  /**
   * Sipariş denemesinin anahtarı sepetle birlikte saklanır (`useIdempotencyKeeper`): yenilemeden sonra aynı gövdeyle
   * yeniden deneme aynı anahtarı taşır. Sepet boşken saklanmaz.
   */
  idempotency(orgId: string): IdempotencyPersistence {
    return {
      load: () => {
        load(orgId);
        return attempts.get(orgId);
      },
      save: (attempt) => {
        if (typeof window === 'undefined') return;
        load(orgId);
        if (attempt && carts.has(orgId)) attempts.set(orgId, attempt);
        else attempts.delete(orgId);
        persist(orgId);
      },
    };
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
  useEffect(() => cartStore.activate(orgId), [orgId]);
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
