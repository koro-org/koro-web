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
 * yazılan kaydın şeması sabittir (`store.test.ts`): `user_id` (sepetin sahibi, WEB-030), `lines[]` = yalnız
 * `offering_id`, `quantity` (kullanıcının yazdığı metin), `title` (katalogdaki teklif başlığı); tutar ve kişisel
 * veri yok. `attempt` = sonucu henüz onaylanmamış
 * sipariş denemesinin `Idempotency-Key`'i ve bağlı olduğu gövde (yenilemeden sonra yeniden deneme aynı anahtarı taşır,
 * Go ilk yanıtı yeniden oynatır: çift sipariş olmaz; DECISIONS-LOG WEB-028). Okunan kayıt şemaya uymuyorsa silinir.
 * Depo yoksa ya da hata verirse (gizli pencere, kota, engelli site verisi) sepet yalnız bellekte yaşar.
 * Sunucuda (SSR) her okuma boş sepettir ve sunucu hiç yazmaz: modül durumu istekler arasında paylaşılmaz.
 *
 * Sepet giriş yapan kullanıcıya bağlıdır (WEB-030): her işlem `CartOwner` (şirket + `getMe.user_id`) alır, kayıt
 * `user_id` taşır. Bellek tek kullanıcınındır: başka kullanıcı gelince (oturum düşüp aynı sekmede başkası girdi)
 * bellek boşalır, depodaki kaydı kullanıcısı tutmuyorsa okunmadan silinir. Aynı kullanıcı yeniden girince sepet kalır.
 */
const STORAGE_PREFIX = 'koro.cart.v1.';
const storageKey = (orgId: string) => `${STORAGE_PREFIX}${orgId}`;

/** Depoya yazılan kaydın şeması (fazla alan → kayıt geçersiz). */
export const storedCartSchema = z.strictObject({
  user_id: z.uuid(),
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

/** Sepetin sahibi: şirket + oturumdaki kullanıcı (`getMe.user_id`; sunucu bağlamından, `OrgContext.userId`). */
export type CartOwner = { orgId: string; userId: string };

const carts = new Map<string, Cart>();
const attempts = new Map<string, IdempotencyAttempt>();
/** Deposu bu sekmede bir kez okunmuş şirketler. */
const loaded = new Set<string>();
const listeners = new Set<() => void>();
/** Belleğin sahibi kullanıcı (bu sekmede en son işlem yapan). */
let currentUser: string | undefined;

/** Kullanıcı değiştiyse önceki kullanıcının belleği silinir; depodaki kayıtlar okunurken denetlenir (`load`). */
function own(userId: string): void {
  if (currentUser === userId) return;
  carts.clear();
  attempts.clear();
  loaded.clear();
  currentUser = userId;
}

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
    if (!parsed.success || parsed.data.user_id !== currentUser) {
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
    if (!cart || currentUser === undefined) {
      store.removeItem(storageKey(orgId));
      return;
    }
    const record: StoredCart = {
      user_id: currentUser,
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

function read({ orgId, userId }: CartOwner): Cart {
  own(userId);
  load(orgId);
  return carts.get(orgId) ?? EMPTY_CART;
}

function write(owner: CartOwner, next: Cart): void {
  if (typeof window === 'undefined' || next === read(owner)) return;
  const { orgId } = owner;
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
  put(owner: CartOwner, line: CartLine): boolean {
    const next = putLine(read(owner), line);
    if (next === 'full') return false;
    write(owner, next);
    return true;
  },
  setQuantity(owner: CartOwner, offeringId: string, quantity: string): void {
    write(owner, setLineQuantity(read(owner), offeringId, quantity));
  },
  remove(owner: CartOwner, offeringId: string): void {
    write(owner, removeLine(read(owner), offeringId));
  },
  clear(owner: CartOwner): void {
    write(owner, EMPTY_CART);
  },
  /** Başka şirketin paneline geçildi: öteki şirketlerin sepetleri (bellek + depo) silinir. */
  activate({ orgId, userId }: CartOwner): void {
    if (typeof window === 'undefined') return;
    const switched = currentUser !== undefined && currentUser !== userId;
    own(userId);
    const others = [...new Set([...carts.keys(), ...attempts.keys()])].filter((id) => id !== orgId);
    removeStored((store) => storedKeys(store).filter((key) => key !== storageKey(orgId)));
    for (const id of others) {
      carts.delete(id);
      attempts.delete(id);
      loaded.delete(id);
    }
    if (switched || others.length > 0) notify();
  },
  /** Çıkış: bütün sepetler (bellek + depo) silinir. */
  clearAll(): void {
    removeStored(storedKeys);
    carts.clear();
    attempts.clear();
    loaded.clear();
    currentUser = undefined;
    notify();
  },
  /**
   * Sipariş denemesinin anahtarı sepetle birlikte saklanır (`useIdempotencyKeeper`): yenilemeden sonra aynı gövdeyle
   * yeniden deneme aynı anahtarı taşır. Sepet boşken saklanmaz.
   */
  idempotency({ orgId, userId }: CartOwner): IdempotencyPersistence {
    return {
      load: () => {
        own(userId);
        load(orgId);
        return attempts.get(orgId);
      },
      save: (attempt) => {
        if (typeof window === 'undefined') return;
        own(userId);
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

/** Kullanıcının şirketteki sepeti; değişince yeniden çizer. Sunucuda ve hidrasyonda boş sepet. */
export function useCart({ orgId, userId }: CartOwner): CartHandle {
  const cart = useSyncExternalStore(
    subscribe,
    () => read({ orgId, userId }),
    () => EMPTY_CART,
  );
  useEffect(() => cartStore.activate({ orgId, userId }), [orgId, userId]);
  return useMemo(() => {
    const owner = { orgId, userId };
    return {
      cart,
      put: (line) => cartStore.put(owner, line),
      setQuantity: (offeringId, quantity) => cartStore.setQuantity(owner, offeringId, quantity),
      remove: (offeringId) => cartStore.remove(owner, offeringId),
      clear: () => cartStore.clear(owner),
    };
  }, [cart, orgId, userId]);
}
