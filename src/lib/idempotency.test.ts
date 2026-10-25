import { describe, expect, it } from 'vitest';

import { IDEMPOTENCY_HEADER, idempotencyKeeper, newIdempotencyKey } from './idempotency';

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
