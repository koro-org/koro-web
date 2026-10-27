import { describe, expect, it } from 'vitest';

import en from '@/messages/en.json';
import tr from '@/messages/tr.json';

import { problemCodes } from './generated/problem-codes';
import { ApiError } from './http';
import { AUDIENCE_NAMESPACES, problemMessageKey } from './problems';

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

  it('okura özgü metinler (buyerErrors.*) katalogdaki, errors.* metni olan modül kodları içindir', () => {
    for (const ns of Object.values(AUDIENCE_NAMESPACES)) {
      const codes = keysOf((tr as Record<string, object>)[ns]!);
      expect(codes.length).toBeGreaterThan(0);
      expect(codes.filter((c) => !problemCodes.has(c) || !has(`errors.${c}`))).toEqual([]);
    }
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

  it('alıcı okurunda önce alıcı metni, yoksa errors.<kod>; okur yoksa satıcı metni (WEB-026)', () => {
    const payee = new ApiError(409, { code: 'catalog.payee_not_active', status: 409 });
    expect(problemMessageKey(payee, has, 'buyer')).toBe('buyerErrors.catalog.payee_not_active');
    expect(problemMessageKey(payee, has)).toBe('errors.catalog.payee_not_active');
    const soldOut = new ApiError(409, { code: 'catalog.sold_out', status: 409 });
    expect(problemMessageKey(soldOut, has, 'buyer')).toBe('errors.catalog.sold_out');
  });

  it('ağ hatası ve bilinmeyen durum', () => {
    expect(problemMessageKey(new TypeError('fetch failed'), has)).toBe('errors.network');
    expect(problemMessageKey(new ApiError(418, null), has)).toBe('errors.generic');
  });
});
