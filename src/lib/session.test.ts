import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { readSessionCookie, SESSION_COOKIE } from './session';

describe('SESSION_COOKIE', () => {
  it('backend sözleşmesindeki sessionCookie adıyla aynı', () => {
    const spec = readFileSync(new URL('../../api/openapi.yaml', import.meta.url), 'utf8');
    const m = spec.match(/sessionCookie:\s*\n\s*in: cookie\s*\n\s*name: (\S+)/);
    expect(m?.[1]).toBe(SESSION_COOKIE);
  });
});

describe('readSessionCookie', () => {
  it('ham Cookie başlığından yalnız oturumu okur', () => {
    expect(readSessionCookie(`a=1; ${SESSION_COOKIE}=abc_DEF-1; b=2`)).toBe('abc_DEF-1');
  });
  it.each([
    null,
    '',
    'a=1',
    `${SESSION_COOKIE}=`,
    `${SESSION_COOKIE}="x y"`,
    `x${SESSION_COOKIE}=v`,
  ])('%s → yok', (header) => {
    expect(readSessionCookie(header)).toBeUndefined();
  });
});
