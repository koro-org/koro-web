import { describe, expect, it } from 'vitest';

import en from '@/messages/en.json';
import tr from '@/messages/tr.json';

import { problemCodes } from './generated/problem-codes';
import { ApiError } from './http';
import { problemMessageKey } from './problems';

function keysOf(obj: object, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === 'object' ? keysOf(v, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}

const trKeys = new Set(keysOf(tr));
const has = (key: string) => trKeys.has(key);

describe('çeviriler', () => {
  it('tr ve en aynı anahtarları taşır', () => {
    expect(keysOf(en).sort()).toEqual([...trKeys].sort());
  });

  it('errors.* anahtarları backend problems.json kataloğunda var (generic/network hariç)', () => {
    const unknown = keysOf(tr.errors)
      .filter((k) => k !== 'generic' && k !== 'network')
      .filter((k) => !problemCodes.has(k));
    expect(unknown).toEqual([]);
  });

  it('tüm platform (önceksiz) kodlarının çevirisi var', () => {
    const missing = [...problemCodes].filter((c) => !c.includes('.')).filter((c) => !has(`errors.${c}`));
    expect(missing).toEqual([]);
  });
});

describe('problemMessageKey', () => {
  it('katalogdaki kodun çevirisi varsa onu seçer', () => {
    const e = new ApiError(429, { code: 'rate_limited', status: 429 });
    expect(problemMessageKey(e, has)).toBe('errors.rate_limited');
  });

  it('çevirisi olmayan modül kodunda durum koduna düşer', () => {
    const code = [...problemCodes].find((c) => c.includes('.') && !has(`errors.${c}`))!;
    expect(problemMessageKey(new ApiError(404, { code }), has)).toBe('errors.not_found');
  });

  it('type URI’sinden kodu çıkarır', () => {
    const e = new ApiError(401, { type: 'urn:koro:problem:unauthenticated' });
    expect(problemMessageKey(e, has)).toBe('errors.unauthenticated');
  });

  it('ağ hatası ve bilinmeyen durum', () => {
    expect(problemMessageKey(new TypeError('fetch failed'), has)).toBe('errors.network');
    expect(problemMessageKey(new ApiError(418, null), has)).toBe('errors.generic');
  });
});
