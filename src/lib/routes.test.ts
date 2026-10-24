import { describe, expect, it } from 'vitest';

import { isProtectedPath, safeNextPath } from './routes';

describe('isProtectedPath', () => {
  it.each(['/panel', '/profil/duzenle', '/kulup', '/kulup/ayarlar', '/admin', '/universite'])(
    '%s korumalı',
    (p) => expect(isProtectedPath(p)).toBe(true),
  );
  it.each(['/', '/kulupler/odtu-robotik', '/etkinlikler/x', '/sirketler/y', '/giris', '/paneller'])(
    '%s public',
    (p) => expect(isProtectedPath(p)).toBe(false),
  );
});

describe('safeNextPath', () => {
  it('göreli yolu kabul eder', () => expect(safeNextPath('/panel?x=1')).toBe('/panel?x=1'));
  it.each([
    '//evil.example',
    '/\\evil.example',
    'https://evil.example',
    'javascript:alert(1)',
    '/a\nb',
    null,
  ])('%s → varsayılan', (v) => expect(safeNextPath(v)).toBe('/panel'));
});
