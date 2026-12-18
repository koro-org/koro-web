import { useState } from 'react';

import { sha256Hex } from './sha256';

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

/**
 * Tam IBAN taşıyan gövdenin özeti (WEB-137): tutucular gövdenin kopyasını saklar, bu yüzden böyle bir gövde onlara
 * yalnız özetiyle verilir (`headers(await bodyDigest(komut))`). Yeniden doğrulama kanıtı özete girmez: Go kanıtı isteğin
 * kimliğine saymaz, yeniden denemede yazılan yeni kod aynı anahtarı taşımalıdır.
 */
export function bodyDigest(body: unknown): Promise<string> {
  return sha256Hex(new TextEncoder().encode(JSON.stringify(body)));
}

/** Son denemenin gövdesi (JSON) ve anahtarı. */
export type IdempotencyAttempt = { body: string; key: string };

/**
 * İsteğe bağlı saklama (WEB-028): yenilemeden sonra aynı gövdeyle yeniden deneme aynı anahtarı taşısın diye son deneme
 * sayfa dışında tutulabilir (yalnız sepet: `cartStore.idempotency`). Verilmezse anahtar yalnız bellekte.
 */
export type IdempotencyPersistence = {
  load(): IdempotencyAttempt | undefined;
  save(attempt: IdempotencyAttempt | undefined): void;
};

export type IdempotencyKeeper = {
  /** `body` için istek başlığı; gövde öncekinin aynısıysa anahtar da aynı. */
  headers(body?: unknown): Record<string, string>;
  /** Sonraki istek yeni anahtar alır (işlem tamamlandı). */
  reset(): void;
};

export function idempotencyKeeper(
  newKey: () => string = newIdempotencyKey,
  persistence?: IdempotencyPersistence,
): IdempotencyKeeper {
  let last: IdempotencyAttempt | undefined;
  let loaded = false;
  return {
    headers(body) {
      if (!loaded) {
        loaded = true;
        last ??= persistence?.load();
      }
      const json = JSON.stringify(body ?? null);
      if (last?.body !== json) {
        last = { body: json, key: newKey() };
        persistence?.save(last);
      }
      return { [IDEMPOTENCY_HEADER]: last.key };
    },
    reset() {
      last = undefined;
      loaded = true;
      persistence?.save(undefined);
    },
  };
}

/** Bileşen ömrü boyunca tek `IdempotencyKeeper` (saklama ilk çizimde sabitlenir). */
export function useIdempotencyKeeper(persistence?: IdempotencyPersistence): IdempotencyKeeper {
  const [keeper] = useState(() => idempotencyKeeper(newIdempotencyKey, persistence));
  return keeper;
}
