import { useState } from 'react';

/**
 * `Idempotency-Key` (backend 04 §1.8; 8–255, `^[A-Za-z0-9_-]+$`). Aynı anahtar + aynı gövde → Go ilk yanıtı yeniden
 * oynatır (`Idempotent-Replayed`), aynı anahtar + farklı gövde → 422 `idempotency.key_reused`. Bu yüzden anahtar
 * gövdeye bağlıdır: gövde değişmeden yapılan yeniden deneme (ör. ağ hatasından sonra) aynı anahtarı taşır, gövde
 * değişince yenisi üretilir. Bilinçli yeni bir işlem (ör. bileti ikinci kez e-postayla gönder) `reset()` ile başlar.
 */
export const IDEMPOTENCY_HEADER = 'Idempotency-Key';

export function newIdempotencyKey(): string {
  return crypto.randomUUID();
}

export type IdempotencyKeeper = {
  /** `body` için istek başlığı; gövde öncekinin aynısıysa anahtar da aynı. */
  headers(body?: unknown): Record<string, string>;
  /** Sonraki istek yeni anahtar alır (işlem tamamlandı). */
  reset(): void;
};

export function idempotencyKeeper(newKey: () => string = newIdempotencyKey): IdempotencyKeeper {
  let last: { body: string; key: string } | undefined;
  return {
    headers(body) {
      const json = JSON.stringify(body ?? null);
      if (last?.body !== json) last = { body: json, key: newKey() };
      return { [IDEMPOTENCY_HEADER]: last.key };
    },
    reset() {
      last = undefined;
    },
  };
}

/** Bileşen ömrü boyunca tek `IdempotencyKeeper`. */
export function useIdempotencyKeeper(): IdempotencyKeeper {
  const [keeper] = useState(() => idempotencyKeeper());
  return keeper;
}
