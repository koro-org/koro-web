import { describe, expect, it } from 'vitest';

import { buildCsp, createNonce, parseStorageOrigin } from './csp';

describe('buildCsp', () => {
  it('üretimde nonce’lu, unsafe-inline/unsafe-eval içermez, çerçevelemeyi kapatır', () => {
    const csp = buildCsp('n0nce');
    expect(csp).toContain("script-src 'self' 'nonce-n0nce' 'strict-dynamic'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain('upgrade-insecure-requests');
    expect(csp).not.toContain('unsafe-inline');
    expect(csp).not.toContain('unsafe-eval');
  });

  it('geliştirmede unsafe-eval var, upgrade-insecure-requests yok', () => {
    const csp = buildCsp('n', { dev: true });
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).not.toContain('upgrade-insecure-requests');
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
