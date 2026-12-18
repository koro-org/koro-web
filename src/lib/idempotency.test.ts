import { describe, expect, it } from 'vitest';

import {
  bodyDigest,
  IDEMPOTENCY_HEADER,
  type IdempotencyAttempt,
  idempotencyKeeper,
  newIdempotencyKey,
} from './idempotency';

describe('idempotencyKeeper', () => {
  it('aynı gövde aynı anahtar, farklı gövde ya da reset yeni anahtar', () => {
    let n = 0;
    const keeper = idempotencyKeeper(() => `key-${++n}-abcdef`);
    const a = keeper.headers({ answers: { x: 1 } })[IDEMPOTENCY_HEADER];
    expect(keeper.headers({ answers: { x: 1 } })[IDEMPOTENCY_HEADER]).toBe(a);
    const b = keeper.headers({ answers: { x: 2 } })[IDEMPOTENCY_HEADER];
    expect(b).not.toBe(a);
    keeper.reset();
    expect(keeper.headers({ answers: { x: 2 } })[IDEMPOTENCY_HEADER]).not.toBe(b);
  });

  it('üretilen anahtar Go biçimine uyar', () => {
    expect(newIdempotencyKey()).toMatch(/^[A-Za-z0-9_-]{8,255}$/);
  });
});

describe('bodyDigest (WEB-137)', () => {
  it('aynı gövde aynı özet; değerler özetten okunmaz', async () => {
    const a = await bodyDigest({ iban: 'TR330006100519786457841326' });
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(await bodyDigest({ iban: 'TR330006100519786457841326' })).toBe(a);
    expect(await bodyDigest({ iban: 'TR330006100519786457841327' })).not.toBe(a);
  });
});

describe('idempotencyKeeper saklamalı (WEB-028)', () => {
  it('yeni anahtarı saklar, saklanan anahtarı aynı gövdede yeniden kullanır, reset siler', () => {
    let stored: IdempotencyAttempt | undefined;
    const persistence = { load: () => stored, save: (a?: IdempotencyAttempt) => void (stored = a) };
    let n = 0;
    const first = idempotencyKeeper(() => `key-${++n}-abcdef`, persistence);
    const key = first.headers({ lines: [1] })[IDEMPOTENCY_HEADER];
    expect(stored).toEqual({ body: '{"lines":[1]}', key });

    // Sayfa yenilendi: yeni bekçi aynı gövdeye aynı anahtarı verir.
    const second = idempotencyKeeper(() => `key-${++n}-abcdef`, persistence);
    expect(second.headers({ lines: [1] })[IDEMPOTENCY_HEADER]).toBe(key);
    // Gövde değişince yeni anahtar saklanır.
    const other = second.headers({ lines: [2] })[IDEMPOTENCY_HEADER];
    expect(other).not.toBe(key);
    expect(stored?.key).toBe(other);
    second.reset();
    expect(stored).toBeUndefined();
  });
});
