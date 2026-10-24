import { describe, expect, it } from 'vitest';

import { buildCsp, createNonce } from './csp';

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
