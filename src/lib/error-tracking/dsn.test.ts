import { describe, expect, it } from 'vitest';

import { parseSentryDsn } from './dsn';

describe('parseSentryDsn (OPS-014)', () => {
  it('boş → kapalı', () => {
    expect(parseSentryDsn(undefined)).toBeUndefined();
    expect(parseSentryDsn('')).toBeUndefined();
  });

  it('zarf adresi ve anahtar; yol önekli kurulum', () => {
    expect(parseSentryDsn('https://abc123@glitchtip.koro.example/7')).toEqual({
      envelopeUrl: 'https://glitchtip.koro.example/api/7/envelope/',
      publicKey: 'abc123',
    });
    expect(parseSentryDsn('https://abc@koro.example:8443/hata/7')?.envelopeUrl).toBe(
      'https://koro.example:8443/hata/api/7/envelope/',
    );
  });

  it('http yalnız geliştirmede', () => {
    expect(() => parseSentryDsn('http://k@localhost:8000/1')).toThrow('KORO_SENTRY_DSN');
    expect(parseSentryDsn('http://k@localhost:8000/1', { dev: true })?.envelopeUrl).toBe(
      'http://localhost:8000/api/1/envelope/',
    );
  });

  it.each([
    'nope',
    'https://glitchtip.koro.example/7',
    'https://k@glitchtip.koro.example/',
    'https://k@glitchtip.koro.example/proje',
    'https://k:eski-gizli@glitchtip.koro.example/7',
    'https://k@glitchtip.koro.example/7?x=1',
  ])('reddedilir, ileti değeri taşımaz: %s', (bad) => {
    expect(() => parseSentryDsn(bad)).toThrow('env: KORO_SENTRY_DSN');
    try {
      parseSentryDsn(bad);
    } catch (e) {
      expect(String(e)).not.toContain('glitchtip.koro.example');
      expect(String(e)).not.toContain('eski-gizli');
    }
  });
});
