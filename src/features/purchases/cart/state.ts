import type { IdempotencyAttempt } from '@/lib/idempotency';

import type { Cart } from './model';

/**
 * Sepetin belleği, sekme deposuna erişimi ve çıkıştaki silme (WEB-211). `store.ts`'ten ayrıdır çünkü çıkış
 * (`useClearSessionState`) her sayfanın üst çubuğundadır: silmek için kayıt şeması (zod, sipariş sözleşmesi) gerekmez,
 * genel sayfaya inmesin. Model yalnız tip olarak alınır. Kayıt kuralları `store.ts`'te; `sessionStorage` sepet için
 * yalnız burada kullanılır.
 */
const STORAGE_PREFIX = 'koro.cart.v1.';
export const storageKey = (orgId: string) => `${STORAGE_PREFIX}${orgId}`;

export const carts = new Map<string, Cart>();
export const attempts = new Map<string, IdempotencyAttempt>();
/** Deposu bu sekmede bir kez okunmuş şirketler. */
export const loaded = new Set<string>();
export const listeners = new Set<() => void>();
/** Belleğin sahibi kullanıcı (bu sekmede en son işlem yapan). */
export const memory: { user: string | undefined } = { user: undefined };

export function storage(): Storage | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
}

export function storedKeys(store: Storage): string[] {
  const keys: string[] = [];
  for (let i = 0; i < store.length; i += 1) {
    const key = store.key(i);
    if (key?.startsWith(STORAGE_PREFIX)) keys.push(key);
  }
  return keys;
}

export function removeStored(keys: (store: Storage) => string[]): void {
  const store = storage();
  if (!store) return;
  try {
    for (const key of keys(store)) store.removeItem(key);
  } catch {
    // Depo erişilemez: bellekteki durum yine silinir.
  }
}

export function notify(): void {
  for (const listener of listeners) listener();
}

/** Çıkış: bütün sepetler (bellek + depo) silinir. */
export function clearAllCarts(): void {
  removeStored(storedKeys);
  carts.clear();
  attempts.clear();
  loaded.clear();
  memory.user = undefined;
  notify();
}
