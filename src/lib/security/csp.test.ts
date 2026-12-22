import { describe, expect, it } from 'vitest';

import { buildCsp, createNonce, parsePublicMediaOrigin, parseStorageOrigin } from './csp';

describe('buildCsp', () => {
  it('üretimde nonce’lu, unsafe-inline/unsafe-eval içermez, çerçevelemeyi kapatır', () => {
    const csp = buildCsp('n0nce');
    expect(csp).toContain("script-src 'self' 'nonce-n0nce' 'strict-dynamic'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'none'");
    expect(csp).toContain('upgrade-insecure-requests');
    expect(csp).not.toContain('unsafe-inline');
    expect(csp).not.toContain('unsafe-eval');
  });

  it('geliştirmede unsafe-eval var, upgrade-insecure-requests yok', () => {
    const csp = buildCsp('n', { dev: true });
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).not.toContain('upgrade-insecure-requests');
  });

  it('service worker ve manifest yalnız aynı origin’den (WEB-057; strict-dynamic’e düşmez)', () => {
    const csp = buildCsp('n');
    expect(csp).toContain("worker-src 'self';");
    expect(csp).toContain("manifest-src 'self';");
  });

  it('her nonce farklı ve en az 128 bit', () => {
    const a = createNonce();
    expect(a).not.toBe(createNonce());
    expect(Buffer.from(a, 'base64')).toHaveLength(16);
  });
});

describe('nesne depolama origin’i (imzalı adrese yükleme)', () => {
  it('verilmezse connect-src yalnız self', () => {
    expect(buildCsp('n')).toContain("connect-src 'self';");
  });

  it('verilen origin connect-src’ye eklenir', () => {
    const storageOrigin = parseStorageOrigin('https://s3.koro.example');
    expect(buildCsp('n', { storageOrigin })).toContain(
      "connect-src 'self' https://s3.koro.example;",
    );
  });

  it.each(['https://s3.koro.example', 'https://s3.koro.example/', 'https://s3.koro.example:9000'])(
    '%s kabul edilir',
    (v) => expect(parseStorageOrigin(v)).toBe(new URL(v).origin),
  );

  it('boş değer: yok', () => {
    expect(parseStorageOrigin(undefined)).toBeUndefined();
    expect(parseStorageOrigin('')).toBeUndefined();
  });

  it.each([
    'http://s3.koro.example',
    'https://s3.koro.example/bucket',
    'https://s3.koro.example?x=1',
    'https://user:pass@s3.koro.example',
    '*.koro.example',
    "https://s3.koro.example 'unsafe-inline'",
    'javascript:alert(1)',
  ])('%s reddedilir (üretim)', (v) => expect(() => parseStorageOrigin(v)).toThrow());

  it('geliştirmede http (yerel SeaweedFS) kabul edilir', () => {
    expect(parseStorageOrigin('http://127.0.0.1:8333', { dev: true })).toBe(
      'http://127.0.0.1:8333',
    );
  });
});

describe('public medya origin’i (kalıcı logo/kapak, BE-120)', () => {
  it('verilmezse img-src dış origin içermez', () => {
    expect(buildCsp('n')).toContain("img-src 'self' blob: data:;");
  });

  it('verilen origin yalnız img-src’ye eklenir', () => {
    const publicMediaOrigin = parsePublicMediaOrigin('https://media.koro.example/');
    const csp = buildCsp('n', { publicMediaOrigin });
    expect(csp).toContain("img-src 'self' blob: data: https://media.koro.example;");
    expect(csp).toContain("connect-src 'self';");
  });

  it('hata iletisi değişken adını taşır', () => {
    expect(() => parsePublicMediaOrigin('https://media.koro.example/bucket')).toThrow(
      'KORO_PUBLIC_MEDIA_ORIGIN',
    );
    expect(() => parseStorageOrigin('https://s3.koro.example/bucket')).toThrow(
      'KORO_STORAGE_ORIGIN',
    );
  });
});
