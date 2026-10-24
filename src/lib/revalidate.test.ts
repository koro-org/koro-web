import { describe, expect, it } from 'vitest';

import { sign, TOLERANCE_SECONDS, verifySignature } from './revalidate';

const SECRET = 'test-secret-0123456789abcdefghijklmnop';
const NOW = 1_800_000_000;
const body = JSON.stringify({ tags: ['club:odtu-robotik'] });

describe('verifySignature', () => {
  it('doğru imzayı kabul eder', () => {
    const ts = String(NOW);
    expect(
      verifySignature(
        SECRET,
        { timestamp: ts, signature: sign(SECRET, ts, body), rawBody: body },
        NOW,
      ),
    ).toEqual({
      ok: true,
    });
  });

  it('gövde değişirse reddeder', () => {
    const ts = String(NOW);
    const r = verifySignature(
      SECRET,
      { timestamp: ts, signature: sign(SECRET, ts, body), rawBody: `${body} ` },
      NOW,
    );
    expect(r).toEqual({ ok: false, reason: 'mismatch' });
  });

  it('başka sırla imzalananı reddeder', () => {
    const ts = String(NOW);
    const r = verifySignature(
      SECRET,
      { timestamp: ts, signature: sign(`${SECRET}x`, ts, body), rawBody: body },
      NOW,
    );
    expect(r).toEqual({ ok: false, reason: 'mismatch' });
  });

  it('tolerans dışı zaman damgasını reddeder (yeniden oynatma)', () => {
    const ts = String(NOW - TOLERANCE_SECONDS - 1);
    const r = verifySignature(
      SECRET,
      { timestamp: ts, signature: sign(SECRET, ts, body), rawBody: body },
      NOW,
    );
    expect(r).toEqual({ ok: false, reason: 'stale' });
  });

  it.each([
    { timestamp: null, signature: 'sha256=00' },
    { timestamp: String(NOW), signature: null },
    { timestamp: 'abc', signature: 'sha256=00' },
  ])('eksik/bozuk başlık → missing (%o)', (h) => {
    expect(verifySignature(SECRET, { ...h, rawBody: body }, NOW)).toEqual({
      ok: false,
      reason: 'missing',
    });
  });
});
